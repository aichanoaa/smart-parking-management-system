package ma.parkwise;

import jakarta.servlet.http.HttpServletRequest;
import java.sql.Connection;
import java.sql.SQLException;

final class Session {
    private static final String USER = "parkwise.user";

    private Session() {}

    static void login(HttpServletRequest request, long id) {
        logout(request);
        request.getSession(true).setAttribute(USER, id);
    }

    static void logout(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null) session.invalidate();
    }

    static long user(HttpServletRequest request) {
        var session = request.getSession(false);
        Object id = session == null ? null : session.getAttribute(USER);
        ApiException.require(id instanceof Long, 401, "Connecte-toi pour continuer.");
        return (Long) id;
    }

    static void admin(HttpServletRequest request, Connection conn) throws SQLException {
        long id = user(request);
        var profile = Db.one(conn, "SELECT role FROM users WHERE id = ?", id);
        ApiException.require(profile != null && "ADMIN".equals(profile.getString("role")),
            403, "Accès administrateur requis.");
    }
}
