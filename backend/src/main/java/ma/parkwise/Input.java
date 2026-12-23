package ma.parkwise;

import jakarta.json.JsonObject;
import jakarta.json.JsonString;
import jakarta.json.JsonNumber;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.Set;

final class Input {
    private Input() {}

    static String text(JsonObject data, String key, int limit) {
        ApiException.require(data != null && data.get(key) instanceof JsonString, 400, "Champ requis : " + key);
        String value = data.getString(key).strip();
        ApiException.require(!value.isEmpty() && value.length() <= limit, 400, "Champ invalide : " + key);
        return value;
    }

    static String email(JsonObject data) {
        String value = text(data, "email", 254).toLowerCase(Locale.ROOT);
        ApiException.require(value.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"), 400, "Adresse email invalide.");
        return value;
    }

    static String password(JsonObject data) {
        return password(data, "password");
    }

    static String password(JsonObject data, String field) {
        ApiException.require(data != null && data.get(field) instanceof JsonString, 400, "Mot de passe requis.");
        String value = data.getString(field);
        ApiException.require(value.length() >= 12 && value.length() <= 128, 400, "Mot de passe de 12 à 128 caractères requis.");
        return value;
    }

    static long integer(JsonObject data, String key, long min, long max) {
        BigDecimal value = number(data, key);
        ApiException.require(value.stripTrailingZeros().scale() <= 0 &&
            value.compareTo(BigDecimal.valueOf(min)) >= 0 && value.compareTo(BigDecimal.valueOf(max)) <= 0,
            400, "Entier invalide : " + key);
        return value.longValueExact();
    }

    static BigDecimal number(JsonObject data, String key) {
        ApiException.require(data != null && data.get(key) instanceof JsonNumber, 400, "Nombre requis : " + key);
        return data.getJsonNumber(key).bigDecimalValue();
    }

    static String choice(JsonObject data, String key, String... allowed) {
        String value = text(data, key, 30);
        ApiException.require(Set.of(allowed).contains(value), 400, "Valeur invalide : " + key);
        return value;
    }

    static String category(JsonObject data) {
        return choice(data, "category", "Standard", "Electric", "Accessible");
    }

    static LocalDateTime time(String value) {
        try {
            LocalDateTime time = LocalDateTime.parse(value.replace(' ', 'T'));
            ApiException.require(time.getYear() >= 1000 && time.getYear() <= 9999 &&
                time.getSecond() == 0 && time.getNano() == 0, 400, "Date à la minute requise.");
            return time;
        } catch (DateTimeParseException ex) {
            throw new ApiException(400, "Date invalide. Format attendu : AAAA-MM-JJTHH:mm.");
        }
    }
}
