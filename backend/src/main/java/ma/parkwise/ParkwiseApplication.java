package ma.parkwise;

import jakarta.ws.rs.ApplicationPath;//Importe l'annotation qui permet de définir le chemin principal de l'API.
import jakarta.ws.rs.core.Application;//Importe la classe Application de Jakarta REST.

@ApplicationPath("/api")//Définit le préfixe commun de toutes les ressources REST.
public class ParkwiseApplication extends Application {
}
