package ma.parkwise;

import jakarta.json.JsonObject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import java.sql.SQLException;

@Path("/auth")
@Consumes("application/json")
@Produces("application/json")
public class AuthResource {
    private static final String PROFILE = "SELECT id, name, email, role FROM users WHERE id = ?";
    @Context HttpServletRequest request;

    @POST @Path("/register")
    public Response register(JsonObject data) throws SQLException {
        String name = Input.text(data, "name", 100);
        String email = Input.email(data);
        String hash = Passwords.hash(Input.password(data));
        JsonObject user = Db.transaction(conn -> {
            long id = Db.insert(conn, "INSERT INTO users(name,email,password_hash) VALUES(?,?,?)", name, email, hash);
            return Db.one(conn, PROFILE, id);
        });
        Session.login(request, user.getJsonNumber("id").longValueExact());
        return Response.status(201).entity(user).build();
    }

    @POST @Path("/login")
    public JsonObject login(JsonObject data) throws SQLException {
        String email = Input.email(data);
        String password = Input.password(data);
        try (var conn = Db.connect()) {
            var account = Db.one(conn, "SELECT id, password_hash FROM users WHERE email = ?", email);
            ApiException.require(Passwords.verify(password, account == null ? null : account.getString("password_hash")),
                401, "Identifiants invalides.");
            long id = account.getJsonNumber("id").longValueExact();
            JsonObject profile = Db.one(conn, PROFILE, id);
            Session.login(request, id);
            return profile;
        }
    }

    @GET @Path("/me")
    public JsonObject me() throws SQLException {
        long id = Session.user(request);
        try (var conn = Db.connect()) {
            var profile = Db.one(conn, PROFILE, id);
            ApiException.require(profile != null, 401, "Session expirée.");
            return profile;
        }
    }

    @PUT @Path("/me")
    public JsonObject updateProfile(JsonObject data) throws SQLException {
        long id = Session.user(request);
        String name = Input.text(data, "name", 100);
        String email = Input.email(data);
        String currentPassword = Input.password(data, "currentPassword");
        return Db.transaction(conn -> {
            verifyCurrent(conn, id, currentPassword);
            Db.change(conn, "UPDATE users SET name=?,email=? WHERE id=?", name, email, id);
            return Db.one(conn, PROFILE, id);
        });
    }

    @POST @Path("/password")
    public Response changePassword(JsonObject data) throws SQLException {
        long id = Session.user(request);
        String currentPassword = Input.password(data, "currentPassword");
        String password = Input.password(data, "newPassword");
        ApiException.require(!password.equals(currentPassword), 400, "Choisis un nouveau mot de passe.");
        Db.transaction(conn -> {
            verifyCurrent(conn, id, currentPassword);
            Db.change(conn, "UPDATE users SET password_hash=? WHERE id=?", Passwords.hash(password), id);
            return null;
        });
        Session.logout(request);
        return Response.noContent().build();
    }

    private static void verifyCurrent(java.sql.Connection conn, long id, String password) throws SQLException {
        var account = Db.one(conn, "SELECT password_hash FROM users WHERE id=? FOR UPDATE", id);
        ApiException.require(account != null, 401, "Session expirée.");
        ApiException.require(Passwords.verify(password, account.getString("password_hash")), 400,
            "Mot de passe actuel incorrect.");
    }

    @POST @Path("/logout")
    public Response logout() {
        Session.logout(request);
        return Response.noContent().build();
    }
}
