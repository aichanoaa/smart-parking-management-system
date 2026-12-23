package ma.parkwise;

import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.SQLException;

@Path("/admin")
@Produces("application/json")
public class AdminResource {
    @Context HttpServletRequest request;

    private <T> T read(Db.Work<T> query) throws SQLException {
        try (var conn = Db.connect()) {
            Session.admin(request,conn);
            return query.run(conn);
        }
    }

    private <T> T write(Db.Work<T> query) throws SQLException {
        return Db.transaction(conn -> {
            Session.admin(request,conn);
            return query.run(conn);
        });
    }


    // PARKWISE_AI_GATEWAY_V1
    @POST @Path("/ai/recognize") @Consumes("application/json")
    public Response recognizeImage(JsonObject data) throws SQLException {
        // Validate the existing session and role before calling the local AI service.
        read(conn -> Boolean.TRUE);
        ApiException.require(data != null, 400, "Image required.");
        String plate = data.getString("plateNumber", "").trim().toUpperCase(java.util.Locale.ROOT);
        ApiException.require(plate.matches("[A-Z0-9]{2,20}"), 400, "Invalid plate number.");
        String mime = data.getString("mime", "");
        ApiException.require(mime.equals("image/jpeg") || mime.equals("image/png"), 400, "Use JPG or PNG.");
        String encoded = data.getString("image", "");
        ApiException.require(!encoded.isEmpty() && encoded.length() <= 6990508, 400, "Image too large (max 5 MB).");
        byte[] image;
        try { image = java.util.Base64.getDecoder().decode(encoded); }
        catch (IllegalArgumentException ex) { throw new BadRequestException("Invalid image."); }
        ApiException.require(image.length > 0 && image.length <= 5 * 1024 * 1024, 400, "Invalid image size.");
        String token = System.getenv("PARKWISE_ANPR_TOKEN");
        if (token == null || token.isBlank())
            return aiError(503, "AI token not configured on the backend.");
        String boundary = "Parkwise" + java.util.UUID.randomUUID().toString().replace("-", "");
        String prefix = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"vehicle."
            + (mime.equals("image/png") ? "png" : "jpg") + "\"\r\nContent-Type: " + mime + "\r\n\r\n";
        String suffix = "\r\n--" + boundary + "\r\nContent-Disposition: form-data; name=\"notify_backend\"\r\n\r\ntrue"
            + "\r\n--" + boundary + "\r\nContent-Disposition: form-data; name=\"plate_number\"\r\n\r\n" + plate
            + "\r\n--" + boundary + "--\r\n";
        try {
            var client = java.net.http.HttpClient.newBuilder()
                    .version(java.net.http.HttpClient.Version.HTTP_1_1)
                    .connectTimeout(java.time.Duration.ofSeconds(5))
                    .build();
            var body = java.net.http.HttpRequest.BodyPublishers.ofByteArrays(java.util.List.of(
                prefix.getBytes(java.nio.charset.StandardCharsets.UTF_8), image,
                suffix.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            var upstream = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:8002/anpr/recognize"))
                .timeout(java.time.Duration.ofSeconds(90))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .header("X-Parkwise-Token", token)
                .POST(body).build();
            var result = client.send(upstream, java.net.http.HttpResponse.BodyHandlers.ofString());
            if (result.statusCode() != 200)
                return aiError(502, "AI service returned HTTP " + result.statusCode() + ". Check its terminal.");
            try (var reader = Json.createReader(new java.io.StringReader(result.body()))) {
                return Response.ok(reader.readObject()).build();
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return aiError(503, "AI request interrupted.");
        } catch (java.io.IOException | jakarta.json.JsonException ex) {
            return aiError(502, "AI service unavailable or invalid response. Check port 8002.");
        }
    }

    private Response aiError(int status, String message) {
        return Response.status(status).entity(Json.createObjectBuilder().add("error", message).build()).build();
    }

    @GET @Path("/dashboard")
    public JsonObject dashboard() throws SQLException {
        return read(conn -> Db.one(conn,"""
            SELECT (SELECT COUNT(*) FROM spots) AS totalSpaces,
                   (SELECT COUNT(*) FROM reservations WHERE status='Active') AS activeSessions,
                   (SELECT COUNT(*) FROM reservations WHERE status='Upcoming') AS upcomingReservations,
                   (SELECT COALESCE(SUM(amount),0) FROM payments WHERE status='Paid') AS paidRevenue,
                   (SELECT COALESCE(SUM(amount),0) FROM payments WHERE status='Pending') AS pendingAmount
            """));
    }

    @GET @Path("/users")
    public JsonArray users() throws SQLException {
        return read(conn -> Db.rows(conn, "SELECT id,name,email,role FROM users ORDER BY id"));
    }

    @PUT @Path("/users/{id}/role") @Consumes("application/json")
    public JsonObject updateRole(@PathParam("id") long id, JsonObject data) throws SQLException {
        long actor = Session.user(request);
        String role = Input.choice(data,"role","USER","ADMIN");
        ApiException.require(actor != id,400,"Impossible de modifier son propre rôle.");
        return write(conn -> {
            // Lock both accounts in a consistent order and recheck permission.
            var users = Db.rows(conn,"SELECT id,role FROM users WHERE id IN (?,?) ORDER BY id FOR UPDATE",actor,id);
            boolean authorized = false, target = false;
            for (int i=0;i<users.size();i++) {
                var user=users.getJsonObject(i);
                long key=user.getJsonNumber("id").longValueExact();
                if (key==actor) authorized="ADMIN".equals(user.getString("role"));
                if (key==id) target=true;
            }
            ApiException.require(authorized,403,"Accès administrateur requis.");
            ApiException.require(target,404,"Utilisateur introuvable.");
            Db.change(conn,"UPDATE users SET role=? WHERE id=?",role,id);
            return Db.one(conn,"SELECT id,name,email,role FROM users WHERE id=?",id);
        });
    }

    private static final String PAYMENT_DETAILS = """
        SELECT p.id,p.reservation_id AS reservationId,u.name AS userName,u.email AS userEmail,
               a.name AS areaName,p.amount,p.status,p.created_at AS createdAt,
               (SELECT MAX(e.recorded_at) FROM payment_events e WHERE e.payment_id=p.id) AS lastEventAt
        FROM payments p JOIN reservations r ON r.id=p.reservation_id
        JOIN users u ON u.id=r.user_id JOIN spots s ON s.id=r.spot_id
        JOIN areas a ON a.id=s.area_id
        """;

    @GET @Path("/payments")
    public JsonArray payments() throws SQLException {
        return read(conn -> Db.rows(conn,PAYMENT_DETAILS+" ORDER BY p.id DESC"));
    }

    @POST @Path("/payments/{id}/{action: confirm-cash|record-refund}")
    public JsonObject paymentAction(@PathParam("id") long id,@PathParam("action") String action) throws SQLException {
        long actor = Session.user(request);
        return write(conn -> {
            var payment = Db.one(conn,"SELECT id,status FROM payments WHERE id=? FOR UPDATE",id);
            ApiException.require(payment!=null,404,"Paiement introuvable.");
            boolean confirm="confirm-cash".equals(action);
            String required=confirm?"Pending":"Paid";
            String next=confirm?"Paid":"Refunded";
            ApiException.require(required.equals(payment.getString("status")),409,"Transition de paiement impossible.");
            Db.change(conn,"UPDATE payments SET status=? WHERE id=?",next,id);
            Db.insert(conn,"INSERT INTO payment_events(payment_id,admin_id,action,recorded_at) VALUES(?,?,?,?)",
                id,actor,confirm?"CashConfirmed":"RefundRecorded",Booking.now());
            return Db.one(conn,PAYMENT_DETAILS+" WHERE p.id=?",id);
        });
    }

    @GET @Path("/payments/{id}/events")
    public JsonArray paymentEvents(@PathParam("id") long id) throws SQLException {
        return read(conn -> Db.rows(conn,"""
            SELECT e.id,e.action,e.recorded_at AS recordedAt,u.name AS adminName
            FROM payment_events e JOIN users u ON u.id=e.admin_id
            WHERE e.payment_id=? ORDER BY e.id
            """,id));
    }

    @GET @Path("/reservations")
    public JsonArray reservations() throws SQLException {
        return read(conn -> Db.rows(conn, Booking.DETAILS + " ORDER BY r.id DESC"));
    }

    @GET @Path("/activity")
    public JsonArray activity() throws SQLException {
        return read(conn -> Db.rows(conn, """
            SELECT id,reservation_id AS reservationId,plate,direction,recorded_at AS recordedAt
            FROM activity ORDER BY id DESC LIMIT 100
            """));
    }

    @POST @Path("/areas") @Consumes("application/json")
    public Response createArea(JsonObject data) throws SQLException {
        String name = Input.text(data,"name",100);
        String address = Input.text(data,"address",180);
        long floors = Input.integer(data,"floors",1,20);
        long id = write(conn -> Db.insert(conn,"INSERT INTO areas(name,address,floors) VALUES(?,?,?)",name,address,floors));
        return created(id);
    }

    @PUT @Path("/areas/{id}") @Consumes("application/json")
    public Response editArea(@PathParam("id") long id,JsonObject data) throws SQLException {
        String name = Input.text(data,"name",100);
        String address = Input.text(data,"address",180);
        long floors = Input.integer(data,"floors",1,20);
        return write(conn -> {
            lockArea(conn,id);
            var spot = Db.one(conn,"SELECT id FROM spots WHERE area_id=? AND floor>=? LIMIT 1",id,floors);
            ApiException.require(spot==null,409,"Déplace d'abord les places situées aux étages supprimés.");
            Db.change(conn,"UPDATE areas SET name=?,address=?,floors=? WHERE id=?",name,address,floors,id);
            return Response.noContent().build();
        });
    }

    @DELETE @Path("/areas/{id}")
    public Response deleteArea(@PathParam("id") long id) throws SQLException {
        return write(conn -> deleted(Db.change(conn,"DELETE FROM areas WHERE id=?",id)));
    }

    @POST @Path("/spots") @Consumes("application/json")
    public Response createSpot(JsonObject data) throws SQLException {
        long area = Input.integer(data,"areaId",1,Long.MAX_VALUE);
        long floor = Input.integer(data,"floor",0,19);
        String label = Input.text(data,"label",16);
        String category = Input.category(data);
        BigDecimal rate = rate(data);
        long id = write(conn -> {
            ApiException.require(floor < lockArea(conn,area).getInt("floors"),400,"Étage inexistant.");
            return Db.insert(conn,"INSERT INTO spots(area_id,floor,label,category,hourly_rate) VALUES(?,?,?,?,?)",
                area,floor,label,category,rate);
        });
        return created(id);
    }

    @PUT @Path("/spots/{id}") @Consumes("application/json")
    public Response editSpot(@PathParam("id") long id,JsonObject data) throws SQLException {
        String label = Input.text(data,"label",16);
        String category = Input.category(data);
        String status = Input.choice(data,"status","Available","Occupied","Reserved");
        BigDecimal rate = rate(data);
        return write(conn -> {
            var before = Booking.lockSpot(conn,id);
            if (!before.getString("status").equals(status) && !"Available".equals(status)) {
                var inUse = Db.one(conn,"""
                    SELECT id FROM reservations WHERE spot_id=? AND
                    (status='Active' OR (status='Upcoming' AND end_at>?)) LIMIT 1
                    """,id,Booking.now());
                ApiException.require(inUse==null,409,"La place possède des réservations en cours.");
            }
            Db.change(conn,"UPDATE spots SET label=?,category=?,status=?,hourly_rate=? WHERE id=?",
                label,category,status,rate,id);
            return Response.noContent().build();
        });
    }

    @DELETE @Path("/spots/{id}")
    public Response deleteSpot(@PathParam("id") long id) throws SQLException {
        return write(conn -> deleted(Db.change(conn,"DELETE FROM spots WHERE id=?",id)));
    }

    private static JsonObject lockArea(Connection conn,long id) throws SQLException {
        var area = Db.one(conn,"SELECT floors FROM areas WHERE id=? FOR UPDATE",id);
        ApiException.require(area!=null,404,"Parking introuvable.");
        return area;
    }

    private static BigDecimal rate(JsonObject data) {
        BigDecimal rate = Input.number(data,"hourlyRate");
        ApiException.require(rate.signum()>=0 && rate.compareTo(new BigDecimal("999999.99"))<=0 &&
            rate.stripTrailingZeros().scale()<=2,400,"Tarif horaire invalide.");
        return rate;
    }

    private static Response created(long id) {
        return Response.status(201).entity(Json.createObjectBuilder().add("id",id).build()).build();
    }

    private static Response deleted(int count) {
        ApiException.require(count==1,404,"Enregistrement introuvable.");
        return Response.noContent().build();
    }
}
