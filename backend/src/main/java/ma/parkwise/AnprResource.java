package ma.parkwise;

import jakarta.json.JsonObject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.Locale;

/**
 * Machine-to-machine endpoint used by the Python ANPR service.
 * The endpoint never trusts OCR alone: a valid reservation is required.
 */
@Path("/anpr")
@Produces("application/json")
public class AnprResource {
    @Context HttpServletRequest request;

    @POST
    @Path("/plate-check")
    @Consumes("application/json")
    public JsonObject checkPlate(JsonObject data) throws SQLException {
        String configuredToken = System.getenv("PARKWISE_ANPR_TOKEN");
        ApiException.require(configuredToken != null && !configuredToken.isBlank(),
                503, "ANPR integration is not configured on the Java backend.");

        String suppliedToken = request.getHeader("X-Parkwise-Token");
        ApiException.require(suppliedToken != null && constantTimeEquals(configuredToken, suppliedToken),
                401, "ANPR service authentication failed.");

        String plate = normalize(Input.text(data, "plateNumber", 30));
        ApiException.require(!plate.isBlank(), 400, "Plaque d'immatriculation manquante.");

        return Db.transaction(conn -> {
            LocalDateTime now = Booking.now();

            // An active reservation is an idempotent repeat: do not create a second Entry event.
            var active = Db.one(conn, """
                SELECT r.id, s.label AS parkingSpot, r.status
                FROM reservations r
                JOIN spots s ON s.id = r.spot_id
                WHERE r.status = 'Active'
                  AND r.start_at <= ? AND r.end_at > ?
                  AND REGEXP_REPLACE(UPPER(r.plate), '[^[:alnum:]]', '') = ?
                ORDER BY r.id DESC LIMIT 1
                """, now, now, plate);

            if (active != null) {
                return jakarta.json.Json.createObjectBuilder()
                        .add("authorized", true)
                        .add("alreadyCheckedIn", true)
                        .add("reservationId", active.getJsonNumber("id").longValue())
                        .add("parkingSpot", active.getString("parkingSpot"))
                        .add("status", "Active")
                        .add("message", "Véhicule déjà enregistré dans le parking.")
                        .build();
            }

            var upcoming = Db.one(conn, """
                SELECT r.id, r.user_id AS userId
                FROM reservations r
                WHERE r.status = 'Upcoming'
                  AND r.start_at <= ? AND r.end_at > ?
                  AND REGEXP_REPLACE(UPPER(r.plate), '[^[:alnum:]]', '') = ?
                ORDER BY r.start_at ASC, r.id ASC LIMIT 1
                FOR UPDATE
                """, now, now, plate);

            if (upcoming == null) {
                return jakarta.json.Json.createObjectBuilder()
                        .add("authorized", false)
                        .add("alreadyCheckedIn", false)
                        .add("plateNumber", plate)
                        .add("message", "Aucune réservation valide trouvée pour cette plaque.")
                        .build();
            }

            long reservationId = upcoming.getJsonNumber("id").longValueExact();
            long userId = upcoming.getJsonNumber("userId").longValueExact();

            // Reuse the project's existing check-in rules, spot locking and activity logging.
            JsonObject reservation = Booking.transition(conn, userId, reservationId, "check-in", null);

            return jakarta.json.Json.createObjectBuilder()
                    .add("authorized", true)
                    .add("alreadyCheckedIn", false)
                    .add("reservationId", reservationId)
                    .add("parkingSpot", reservation.getString("label"))
                    .add("status", reservation.getString("status"))
                    .add("message", "Réservation valide. Accès autorisé.")
                    .build();
        });
    }

    private static String normalize(String value) {
        return value.toUpperCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
    }

    private static boolean constantTimeEquals(String expected, String actual) {
        return java.security.MessageDigest.isEqual(
                expected.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                actual.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
}
