package ma.parkwise;

import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import java.sql.SQLException;

@Path("")
@Produces("application/json")
public class ParkingResource {
    @Context HttpServletRequest request;

    @GET @Path("health")
    public JsonObject health() throws SQLException {
        try (var conn = Db.connect()) {
            return Db.one(conn, "SELECT 'ok' AS status");
        }
    }

    @GET @Path("areas")
    public JsonArray areas() throws SQLException {
        try (var conn = Db.connect()) {
            return Db.rows(conn, "SELECT id,name,address,floors FROM areas ORDER BY id");
        }
    }

    @GET @Path("spots")
    public JsonArray spots(@QueryParam("areaId") Long area, @QueryParam("startAt") String start,
                           @QueryParam("endAt") String end) throws SQLException {
        ApiException.require((start == null) == (end == null), 400, "Indique les deux limites du créneau.");
        var from = start == null ? Booking.now() : Input.time(start);
        var to = end == null ? from.plusMinutes(1) : Input.time(end);
        Booking.validate(from,to);
        try (var conn = Db.connect()) {
            return Db.rows(conn, """
                SELECT s.id,s.area_id AS areaId,s.label,s.floor,s.category,s.hourly_rate AS hourlyRate,s.status AS baseStatus,
                  CASE WHEN s.status <> 'Available' THEN s.status
                       WHEN EXISTS(SELECT 1 FROM reservations r WHERE r.spot_id=s.id
                                    AND r.status='Active' AND ?=1) THEN 'Occupied'
                       WHEN EXISTS(SELECT 1 FROM reservations r WHERE r.spot_id=s.id
                                    AND r.status IN ('Upcoming','Active') AND r.start_at < ? AND r.end_at > ?)
                            THEN 'Reserved'
                       ELSE 'Available' END AS status
                FROM spots s WHERE (? IS NULL OR s.area_id=?) ORDER BY s.area_id,s.floor,s.label
                """, start == null ? 1 : 0, to, from, area, area);
        }
    }

    @GET @Path("payments")
    public JsonArray payments() throws SQLException {
        long user = Session.user(request);
        try (var conn = Db.connect()) {
            return Db.rows(conn, """
                SELECT p.id,p.reservation_id AS reservationId,a.name AS areaName,p.amount,p.status,p.created_at AS createdAt
                FROM payments p JOIN reservations r ON p.reservation_id=r.id
                JOIN spots s ON r.spot_id=s.id JOIN areas a ON s.area_id=a.id
                WHERE r.user_id=? ORDER BY p.id DESC
                """,user);
        }
    }

    @GET @Path("payments/{id}/receipt")
    public JsonObject receipt(@PathParam("id") long id) throws SQLException {
        long user = Session.user(request);
        try (var conn = Db.connect()) {
            var receipt = Db.one(conn, """
                SELECT p.id,r.id AS reservationId,r.plate,s.label,p.amount,p.status,
                       a.name AS areaName,p.created_at AS createdAt
                FROM payments p JOIN reservations r ON p.reservation_id=r.id
                JOIN spots s ON r.spot_id=s.id JOIN areas a ON s.area_id=a.id
                WHERE p.id=? AND r.user_id=?
                """,id,user);
            ApiException.require(receipt != null,404,"Relevé introuvable.");
            return Json.createObjectBuilder(receipt).add("currency","USD").build();
        }
    }
}
