package ma.parkwise;

import jakarta.json.JsonObject;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

final class Booking {
    static final String DETAILS = """
        SELECT r.id, r.user_id AS userId, r.spot_id AS spotId, r.vehicle_id AS vehicleId,
               s.area_id AS areaId, s.label, a.name AS areaName, r.plate,
               r.start_at AS startAt, r.end_at AS endAt, r.status, r.rate, r.amount,
               r.checked_in_at AS checkedInAt, r.checked_out_at AS checkedOutAt
        FROM reservations r JOIN spots s ON s.id=r.spot_id JOIN areas a ON a.id=s.area_id
        """;
    private static final ZoneId ZONE = ZoneId.of(System.getenv().getOrDefault("PARKWISE_ZONE", "Africa/Casablanca"));

    private Booking() {}

    static LocalDateTime now() {
        return LocalDateTime.now(ZONE).truncatedTo(ChronoUnit.MINUTES);
    }

    static JsonObject get(Connection conn, long id) throws SQLException {
        return Db.one(conn, DETAILS + " WHERE r.id = ?", id);
    }

    static BigDecimal price(LocalDateTime start, LocalDateTime end, BigDecimal rate) {
        return rate.multiply(BigDecimal.valueOf(Duration.between(start, end).toMinutes()))
            .divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
    }

    static void validate(LocalDateTime start, LocalDateTime end) {
        ApiException.require(end.isAfter(start) && Duration.between(start, end).toHours() < 24,
            400, "La période doit être positive et inférieure à 24 heures.");
    }

    static void noConflict(Connection conn, long spot, long except, LocalDateTime start, LocalDateTime end)
            throws SQLException {
        var conflict = Db.one(conn, """
            SELECT id FROM reservations
            WHERE spot_id=? AND id<>? AND status IN ('Upcoming','Active')
              AND start_at < ? AND end_at > ? LIMIT 1
            """, spot, except, end, start);
        ApiException.require(conflict == null, 409, "Cette place est déjà réservée sur ce créneau.");
    }

    static void noVehicleConflict(Connection conn, long vehicle, long except, LocalDateTime start, LocalDateTime end)
            throws SQLException {
        var conflict = Db.one(conn, """
            SELECT id FROM reservations
            WHERE vehicle_id=? AND id<>? AND status IN ('Upcoming','Active')
              AND start_at < ? AND end_at > ? LIMIT 1
            """,vehicle,except,end,start);
        ApiException.require(conflict==null,409,"Ce véhicule possède déjà une réservation sur ce créneau.");
    }

    static JsonObject lockSpot(Connection conn, long spot) throws SQLException {
        var result = Db.one(conn, "SELECT id,status,hourly_rate AS rate FROM spots WHERE id=? FOR UPDATE", spot);
        ApiException.require(result != null, 404, "Place introuvable.");
        return result;
    }

    static JsonObject create(Connection conn, long user, long spot, long vehicle, LocalDateTime start,
                             LocalDateTime end) throws SQLException {
        var parking = lockSpot(conn, spot);
        ApiException.require("Available".equals(parking.getString("status")), 409, "Place indisponible.");
        var owned = Db.one(conn, "SELECT plate FROM vehicles WHERE id=? AND user_id=? FOR UPDATE", vehicle, user);
        ApiException.require(owned != null, 404, "Véhicule introuvable.");
        noConflict(conn, spot, 0, start, end);
        noVehicleConflict(conn, vehicle, 0, start, end);
        var rate = parking.getJsonNumber("rate").bigDecimalValue();
        long id = Db.insert(conn, """
            INSERT INTO reservations(user_id,vehicle_id,spot_id,plate,start_at,end_at,status,rate,amount)
            VALUES(?,?,?,?,?,?,'Upcoming',?,?)
            """, user, vehicle, spot, owned.getString("plate"), start, end, rate, price(start,end,rate));
        return get(conn, id);
    }

    static JsonObject transition(Connection conn, long user, long id, String action, JsonObject data)
            throws SQLException {
        var pointer = Db.one(conn, "SELECT spot_id FROM reservations WHERE id=? AND user_id=?", id, user);
        ApiException.require(pointer != null, 404, "Réservation introuvable.");
        long spot = pointer.getJsonNumber("spot_id").longValueExact();
        var parking = lockSpot(conn, spot);
        var current = get(conn, id);
        String status = current.getString("status");
        LocalDateTime now = now();
        LocalDateTime start = Input.time(current.getString("startAt"));
        LocalDateTime end = Input.time(current.getString("endAt"));
        String plate = current.getString("plate");
        switch (action) {
            case "cancel" -> {
                ApiException.require("Upcoming".equals(status), 409, "Seule une réservation à venir peut être annulée.");
                Db.change(conn, "UPDATE reservations SET status='Cancelled' WHERE id=?", id);
            }
            case "check-in" -> {
                ApiException.require("Upcoming".equals(status) && !now.isBefore(start) && now.isBefore(end),
                    409, "Le check-in est possible pendant le créneau réservé.");
                var active = Db.one(conn, "SELECT id FROM reservations WHERE spot_id=? AND status='Active'", spot);
                ApiException.require(active == null && "Available".equals(parking.getString("status")), 409, "Cette place est occupée.");
                Db.change(conn, "UPDATE reservations SET status='Active',checked_in_at=? WHERE id=?", now,id);
                record(conn,id,plate,"Entry",now);
            }
            case "check-out" -> {
                ApiException.require("Active".equals(status), 409, "Aucune session active pour cette réservation.");
                Db.change(conn, "UPDATE reservations SET status='Completed',checked_out_at=? WHERE id=?", now,id);
                Db.insert(conn, "INSERT INTO payments(reservation_id,amount,created_at) VALUES(?,?,?)",
                    id,current.getJsonNumber("amount").bigDecimalValue(),now);
                record(conn,id,plate,"Exit",now);
            }
            case "extend" -> {
                var updatedEnd = Input.time(Input.text(data,"endAt",35));
                ApiException.require("Active".equals(status) && updatedEnd.isAfter(end) && updatedEnd.isAfter(now),
                    409, "La nouvelle fin doit prolonger la session active.");
                validate(start,updatedEnd);
                long vehicle = current.getJsonNumber("vehicleId").longValueExact();
                Db.one(conn,"SELECT id FROM vehicles WHERE id=? FOR UPDATE",vehicle);
                noConflict(conn,spot,id,start,updatedEnd);
                noVehicleConflict(conn,vehicle,id,start,updatedEnd);
                var rate = current.getJsonNumber("rate").bigDecimalValue();
                Db.change(conn,"UPDATE reservations SET end_at=?,amount=? WHERE id=?",updatedEnd,price(start,updatedEnd,rate),id);
            }
            default -> throw new ApiException(404, "Action inconnue.");
        }
        return get(conn,id);
    }

    private static void record(Connection conn,long id,String plate,String direction,LocalDateTime time) throws SQLException {
        Db.insert(conn,"INSERT INTO activity(reservation_id,plate,direction,recorded_at) VALUES(?,?,?,?)",
            id,plate,direction,time);
    }
}
