package ma.parkwise;

import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import java.sql.SQLException;

@Path("/reservations")
@Produces("application/json")
public class ReservationResource {
    @Context HttpServletRequest request;

    @GET
    public JsonArray list() throws SQLException {
        long user = Session.user(request);
        try (var conn = Db.connect()) {
            return Db.rows(conn, Booking.DETAILS + " WHERE r.user_id=? ORDER BY r.id DESC", user);
        }
    }

    @POST @Consumes("application/json")
    public Response create(JsonObject data) throws SQLException {
        long user = Session.user(request);
        long spot = Input.integer(data,"spotId",1,Long.MAX_VALUE);
        long vehicle = Input.integer(data,"vehicleId",1,Long.MAX_VALUE);
        var start = Input.time(Input.text(data,"startAt",35));
        var end = Input.time(Input.text(data,"endAt",35));
        Booking.validate(start,end);
        ApiException.require(!start.isBefore(Booking.now()), 400, "Choisis un créneau à venir.");
        var result = Db.transaction(conn -> Booking.create(conn,user,spot,vehicle,start,end));
        return Response.status(201).entity(result).build();
    }

    @POST @Path("/{id}/extend") @Consumes("application/json")
    public JsonObject extend(@PathParam("id") long id, JsonObject data) throws SQLException {
        long user = Session.user(request);
        return Db.transaction(conn -> Booking.transition(conn,user,id,"extend",data));
    }

    @POST @Path("/{id}/{action: cancel|check-in|check-out}")
    public JsonObject transition(@PathParam("id") long id,@PathParam("action") String action) throws SQLException {
        long user = Session.user(request);
        return Db.transaction(conn -> Booking.transition(conn,user,id,action,null));
    }
}
