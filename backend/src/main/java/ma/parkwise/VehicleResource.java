package ma.parkwise;

import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import java.sql.SQLException;
import java.util.Locale;

@Path("/vehicles")//http://localhost:8081/api/vehicles
@Consumes("application/json")// le backend accepte des données JSON.
@Produces("application/json")// le backend retourne des données JSON.

public class VehicleResource {
    private static final String DETAILS = "SELECT id, name, plate, color, category FROM vehicles WHERE user_id = ?";
    @Context HttpServletRequest request;
//permet à Jakarta EE d'injecter automatiquement l'objet représentant la requête HTTP actuelle)==>list:methodes qui affiche les vehicules
   //////READ = affichier les vehicules
    @GET  //demander des informations
    public JsonArray list() throws SQLException { // JsonArray (résultat sous forme de tableau JSON.
        long user = Session.user(request);// recupere les id de l'utilisateur connecte
        try (var conn = Db.connect()) {//On établit une connexion avec MySQL.
            return Db.rows(conn, DETAILS + " ORDER BY id", user);//On exécute une requête SQL pour récupérer les véhicules de cet utilisateur, triés par identifiant.
        }
    }

    /////CREATE : Ajouter un véhicule
    @POST//envoyer de nouvelles données pour créer un élément
    public Response create(JsonObject data) throws SQLException {
        long user = Session.user(request);
        Vehicle vehicle = Vehicle.parse(data);//vérifie et prépare ces informations avant leur insertion
        //data contient les informations envoyées par le frontend
        var created = Db.transaction(conn -> {
            //Une transaction permet de regrouper plusieurs opérations : si elles réussissent, on valide ; si une erreur survient, on annule.
            long id = Db.insert(conn, "INSERT INTO vehicles(user_id,name,plate,color,category) VALUES(?,?,?,?,?)",//On récupère les informations du véhicule qui vient d'être ajouté
                user, vehicle.name(), vehicle.plate(), vehicle.color(), vehicle.category());
            return Db.one(conn, DETAILS + " AND id = ?", user, id);
        });
        return Response.status(201).entity(created).build();
    }

    ////UPDATE = Modifier un véhicule
    @PUT @Path("/{id}")//signifie qu'on ajoute l'identifiant du véhicule dans l'URL
    public JsonObject edit(@PathParam("id") long id, JsonObject data) throws SQLException {
        long user = Session.user(request);
        Vehicle vehicle = Vehicle.parse(data);
        return Db.transaction(conn -> {
            ApiException.require(Db.one(conn, DETAILS + " AND id = ? FOR UPDATE", user, id) != null,
                404, "Véhicule introuvable.");
            Db.change(conn, "UPDATE vehicles SET name=?, plate=?, color=?, category=? WHERE id=? AND user_id=?",
                vehicle.name(), vehicle.plate(), vehicle.color(), vehicle.category(), id, user);
            return Db.one(conn, DETAILS + " AND id = ?", user, id);
        });
    }

    @DELETE @Path("/{id}")
    public Response delete(@PathParam("id") long id) throws SQLException {
        long user = Session.user(request);
        try (var conn = Db.connect()) {
            ApiException.require(Db.change(conn, "DELETE FROM vehicles WHERE id = ? AND user_id = ?", id, user) == 1,
                404, "Véhicule introuvable.");
            return Response.noContent().build();
        }
    }
    ///comprendre la validation   --- Vehicle : représente et valide les données du véhicule.
    private record Vehicle(String name, String plate, String color, String category) {
        static Vehicle parse(JsonObject data) {
            String plate = Input.text(data, "plate", 20).toUpperCase(Locale.ROOT).replaceAll("\\s+", " ");
            ApiException.require(plate.length() <= 20 && plate.matches("[\\p{L}\\p{N}][\\p{L}\\p{N} -]{1,19}"),
                400, "Immatriculation invalide.");
            return new Vehicle(Input.text(data, "name", 100), plate,
                Input.text(data, "color", 60), Input.category(data));
        }
    }//Cette instruction :1. Récupère l'immatriculation depuis le JSON.2. Convertit les lettres en majuscules.3. Remplace les espaces multiples par un seul espace.
}
