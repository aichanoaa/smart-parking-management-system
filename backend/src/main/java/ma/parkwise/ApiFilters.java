package ma.parkwise;

import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.container.ContainerResponseContext;
import jakarta.ws.rs.container.ContainerResponseFilter;
import jakarta.ws.rs.container.PreMatching;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;
import java.util.Set;

@Provider
@PreMatching
public class ApiFilters implements ContainerRequestFilter, ContainerResponseFilter {
    // Local development only. Keep both servers on the same hostname.
    private static final String FRONTEND_ORIGIN = "http://127.0.0.1:5500";

    @Override
    public void filter(ContainerRequestContext request) {
        String origin = request.getHeaderString("Origin");
        if (FRONTEND_ORIGIN.equals(origin)
                && "OPTIONS".equals(request.getMethod())
                && request.getHeaderString("Access-Control-Request-Method") != null) {
            request.abortWith(Response.noContent().build());
            return;
        }
        if (Set.of("POST", "PUT", "PATCH", "DELETE").contains(request.getMethod())) {
            ApiException.require(origin == null || FRONTEND_ORIGIN.equals(origin),
                    403, "Origine non autorisée.");
            ApiException.require("1".equals(request.getHeaderString("X-Parkwise-Request")),
                    403, "En-tête X-Parkwise-Request: 1 requis.");
        }
    }

    @Override
    public void filter(ContainerRequestContext request, ContainerResponseContext response) {
        var headers = response.getHeaders();
        headers.putSingle("Cache-Control", "no-store");
        headers.add("Vary", "Origin");
        if (FRONTEND_ORIGIN.equals(request.getHeaderString("Origin"))) {
            headers.putSingle("Access-Control-Allow-Origin", FRONTEND_ORIGIN);
            headers.putSingle("Access-Control-Allow-Credentials", "true");
            headers.putSingle("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
            headers.putSingle("Access-Control-Allow-Headers", "Content-Type, X-Parkwise-Request");
        }
    }
}
