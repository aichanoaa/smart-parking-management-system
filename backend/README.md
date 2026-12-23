# Parkwise — Backend Jakarta EE

API REST Java, JDBC et MySQL. Le projet Maven produit `parkwise.war`. Les dates sont interprétées dans `Africa/Casablanca` par défaut et les tarifs sont en USD pour correspondre au frontend fourni.

## Installation dans IntelliJ

1. Décompresse l’archive. Copie **le contenu** de son dossier `backend/` dans le dossier `backend/` de ton projet. Copie `database/parkwise.sql` dans ton dossier `database/`.
2. Ouvre `backend/pom.xml` comme projet Maven ou ajoute-le au projet IntelliJ. Utilise un JDK 17 ou 21 et un serveur Jakarta EE 10 tel que Payara 6 ou GlassFish 7.
3. Dans MySQL Workbench, connecte-toi à **MySQL 8**, ouvre `parkwise.sql` et exécute tout le script. Il crée la base `parkwise`, trois parkings et sept places.
4. Crée un compte MySQL dédié depuis ta connexion administrateur. Remplace la valeur entre guillemets par ton propre mot de passe.

   ```sql
   CREATE USER 'parkwise_app'@'localhost' IDENTIFIED BY 'CHOISIS_UN_MOT_DE_PASSE_MYSQL';
   GRANT SELECT, INSERT, UPDATE, DELETE ON parkwise.* TO 'parkwise_app'@'localhost';
   ```

5. Dans PowerShell, démarre le serveur applicatif depuis le terminal où tu as déclaré ces variables. Si le domaine tourne déjà, redémarre-le avec cet environnement. Adapte le port MySQL au besoin.

   ```powershell
   $env:PARKWISE_DB_URL = "jdbc:mysql://localhost:3306/parkwise"
   $env:PARKWISE_DB_USER = "parkwise_app"
   $env:PARKWISE_DB_PASSWORD = Read-Host "Mot de passe MySQL"
   cd backend
   mvn clean package
   asadmin start-domain
   asadmin deploy --force=true --contextroot parkwise target/parkwise.war
   ```

   `asadmin` se trouve dans le dossier `bin` de Payara ou GlassFish. Tu peux aussi déployer le WAR via la console d’administration du serveur après l’avoir démarré avec les variables.

6. Ouvre [http://localhost:8080/parkwise/api/health](http://localhost:8080/parkwise/api/health). Le résultat attendu est `{"status":"ok"}`. Essaie ensuite [les places](http://localhost:8080/parkwise/api/spots).

## Premier compte et parcours à tester dans PowerShell

Le serveur utilise une session HTTP. Pour les écritures, envoie l’en-tête `X-Parkwise-Request: 1` et pour les corps JSON envoie `Content-Type: application/json`.

```powershell
$api = "http://localhost:8080/parkwise/api"
$headers = @{ "X-Parkwise-Request" = "1" }
$password = Read-Host "Mot de passe du compte Parkwise (12 caractères minimum)"

$account = @{
    name = "Aicha Demo"
    email = "demo@parkwise.test"
    password = $password
} | ConvertTo-Json -Compress

Invoke-RestMethod "$api/auth/register" -Method Post -Headers $headers `
    -ContentType "application/json" -Body $account -SessionVariable session

$vehicleBody = @{
    name = "Dacia Sandero"
    plate = "12345-A-26"
    color = "Blanc"
    category = "Standard"
} | ConvertTo-Json -Compress

$vehicle = Invoke-RestMethod "$api/vehicles" -Method Post -Headers $headers `
    -ContentType "application/json" -Body $vehicleBody -WebSession $session

$spot = Invoke-RestMethod "$api/spots" |
    Where-Object { $_.status -eq "Available" } | Select-Object -First 1

$bookingDay = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
$bookingBody = @{
    spotId = $spot.id
    vehicleId = $vehicle.id
    startAt = "${bookingDay}T10:00"
    endAt = "${bookingDay}T12:00"
} | ConvertTo-Json -Compress

Invoke-RestMethod "$api/reservations" -Method Post -Headers $headers `
    -ContentType "application/json" -Body $bookingBody -WebSession $session

Invoke-RestMethod "$api/reservations" -WebSession $session
```

Pour retester avec le même email, utilise `POST /auth/login` avec l’email et le mot de passe, puis choisis une nouvelle plaque ou réutilise le véhicule existant. Pour créer ton premier administrateur, inscris un compte puis exécute dans Workbench :

```sql
UPDATE parkwise.users SET role = 'ADMIN' WHERE email = 'demo@parkwise.test';
```

## Routes principales

| Méthode | Route après `/parkwise/api` | Fonction |
| --- | --- | --- |
| GET | `/health` | Vérifier la connexion MySQL |
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Gérer le compte et la session |
| GET | `/auth/me` | Lire le profil connecté |
| GET | `/areas`, `/spots` | Consulter les parkings et places |
| GET, POST | `/vehicles` | Lister ou ajouter un véhicule |
| PUT, DELETE | `/vehicles/{id}` | Modifier ou supprimer un véhicule |
| GET, POST | `/reservations` | Lister ou réserver |
| POST | `/reservations/{id}/cancel`, `/check-in`, `/check-out`, `/extend` | Annuler, entrer, sortir, prolonger |
| GET | `/payments`, `/payments/{id}/receipt` | Historique et détail d’un montant |
| GET | `/admin/dashboard`, `/admin/users`, `/admin/reservations`, `/admin/activity` | Supervision |
| POST, PUT, DELETE | `/admin/areas`, `/admin/spots` | Créer à la racine, modifier et supprimer avec `/{id}` |

`GET /spots` accepte `areaId`, `startAt` et `endAt`. Sans dates, la route renvoie l’état actuel. La création d’une réservation attend `spotId`, `vehicleId`, `startAt` et `endAt`. Une prolongation attend `endAt`. Les dates sont au format `AAAA-MM-JJTHH:mm`. Le check-in est autorisé pendant le créneau, et le checkout crée une créance `Pending`. Le tarif est figé à la réservation, avec un calcul au prorata des minutes. Une place ou un véhicule référencé par une réservation reste dans la base pour préserver l’historique.

## Relier ton frontend

Le frontend précédent est une démo autonome. Pour le connecter, copie les dossiers `src/`, `css/`, `js/` et `images/` de ton `frontend/` adapté dans `backend/src/main/webapp/`. Ainsi, l’interface sera sur `/parkwise/src/` et l’API sur le même hôte et port. Si tu utilises le ZIP frontend d’origine, copie le contenu de `smart-parking/` dans `webapp/` et ouvre `/parkwise/`.

Dans tes gestionnaires JavaScript, remplace progressivement les accès au stockage local par des appels API. Exemple pour la disponibilité :

```js
const response = await fetch("/parkwise/api/spots");
if (!response.ok) throw new Error("Impossible de charger les places");
const spots = await response.json();
```

Exemple pour la connexion :

```js
async function login(email, password) {
  const response = await fetch("/parkwise/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-Parkwise-Request": "1"
    },
    body: JSON.stringify({ email, password })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Connexion impossible");
  return data;
}
```

Utilise les identifiants numériques renvoyés par l’API à la place des identifiants fictifs. Pour les réservations, regroupe la date et l’heure du formulaire en `startAt` et `endAt`. Garde les données de démonstration uniquement pour les écrans qui restent à brancher.

Le journal d’accès est alimenté par les check-in/check-out. La caméra ANPR, le prestataire de paiement et l’envoi des emails de réinitialisation restent des intégrations séparées. Le déploiement décrit ici vise un usage local. Pour un hébergement public, configure HTTPS, des cookies de session Secure et des limites sur les tentatives de connexion.

[Documentation Jakarta EE](https://jakarta.ee/learn/)


## ANPR / Python AI integration

The Python service sends recognized plates to `POST /parkwise/api/anpr/plate-check`. This endpoint is machine-to-machine and does not use a logged-in user session.

Before starting or restarting Payara/GlassFish, set a shared secret in the same environment as the server:

```powershell
$env:PARKWISE_ANPR_TOKEN = "USE_A_LONG_RANDOM_SECRET"
```

Set the identical `PARKWISE_ANPR_TOKEN` in the Python service environment. The Python service also sends `X-Parkwise-Request: 1`, as required by the existing API write filter.

The Java endpoint checks the reservation against the current Morocco-local time and calls the existing `Booking.transition(..., "check-in", ...)` logic. It does not grant access based on OCR alone. See `../ai-module/README.md` for Python installation and model setup.
