package ma.parkwise;

import jakarta.json.Json;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

final class ApiException extends WebApplicationException {
    ApiException(int status, String message) {
        super(Response.status(status).type(MediaType.APPLICATION_JSON)
            .entity(Json.createObjectBuilder().add("error", message).build()).build());
    }

    static void require(boolean condition, int status, String message) {
        if (!condition) throw new ApiException(status, message);
    }
}
