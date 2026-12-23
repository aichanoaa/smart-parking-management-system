package ma.parkwise;

import jakarta.json.Json;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import java.sql.SQLException;
import java.util.logging.Level;
import java.util.logging.Logger;

@Provider
public class SqlErrors implements ExceptionMapper<SQLException> {
    @Override
    public Response toResponse(SQLException error) {
        int code = error.getErrorCode();
        boolean conflict = code == 1062 || code == 1451 || code == 1452 || code == 1213 || code == 1205;
        if (!conflict) Logger.getLogger(getClass().getName()).log(Level.SEVERE, "Parkwise database error", error);
        String message = conflict ? "Doublon, dépendance ou modification concurrente." : "Erreur de base de données.";
        return Response.status(conflict ? 409 : 500).type(MediaType.APPLICATION_JSON)
            .entity(Json.createObjectBuilder().add("error", message).build()).build();
    }
}
