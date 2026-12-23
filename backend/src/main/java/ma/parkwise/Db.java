package ma.parkwise;

import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import java.math.BigDecimal;
import java.sql.*;
import java.time.temporal.TemporalAccessor;

final class Db {
    private Db() {}

    static Connection connect() throws SQLException {
        String user = System.getenv("PARKWISE_DB_USER");
        String password = System.getenv("PARKWISE_DB_PASSWORD");

        if (user == null || password == null) {
            throw new SQLException(
                    "Set PARKWISE_DB_USER and PARKWISE_DB_PASSWORD."
            );
        }

        try {
            Class.forName("com.mysql.cj.jdbc.Driver");
        } catch (ClassNotFoundException e) {
            throw new SQLException("MySQL JDBC Driver not found", e);
        }
        ///Ouvrir la connexion
        return DriverManager.getConnection(
                System.getenv().getOrDefault(
                        "PARKWISE_DB_URL",
                        "jdbc:mysql://localhost:3306/parkwise"
                ),
                user,
                password
        );
    }
    @FunctionalInterface
    interface Work<T> {
        T run(Connection connection) throws SQLException;
    }

    static <T> T transaction(Work<T> work) throws SQLException {
        try (var conn = connect()) {
            conn.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
            conn.setAutoCommit(false);
            try {
                T result = work.run(conn);
                conn.commit();
                return result;
            } catch (SQLException | RuntimeException failure) {
                try {
                    conn.rollback();
                } catch (SQLException rollbackFailure) {
                    failure.addSuppressed(rollbackFailure);
                }
                throw failure;
            }
        }
    }

    private static void bind(PreparedStatement statement, Object... values) throws SQLException {
        for (int i = 0; i < values.length; i++) {
            Object value = values[i];
            statement.setObject(i + 1, value instanceof TemporalAccessor ? value.toString().replace('T', ' ') : value);
        }
    }

    static JsonArray rows(Connection conn, String sql, Object... values) throws SQLException {
        try (var statement = conn.prepareStatement(sql)) {
            bind(statement, values);
            try (var result = statement.executeQuery()) {
                var rows = Json.createArrayBuilder();
                var columns = result.getMetaData();
                while (result.next()) {
                    var row = Json.createObjectBuilder();
                    for (int i = 1; i <= columns.getColumnCount(); i++) {
                        String label = columns.getColumnLabel(i);
                        Object value = result.getObject(i);
                        if (value == null) row.addNull(label);
                        else if (value instanceof BigDecimal amount) row.add(label, amount);
                        else if (value instanceof Number number) row.add(label, number.longValue());
                        else row.add(label, value.toString());
                    }
                    rows.add(row);
                }
                return rows.build();
            }
        }
    }

    static JsonObject one(Connection conn, String sql, Object... values) throws SQLException {
        JsonArray result = rows(conn, sql, values);
        return result.isEmpty() ? null : result.getJsonObject(0);
    }

    static int change(Connection conn, String sql, Object... values) throws SQLException {
        try (var statement = conn.prepareStatement(sql)) {
            bind(statement, values);
            return statement.executeUpdate();
        }
    }

    static long insert(Connection conn, String sql, Object... values) throws SQLException {
        try (var statement = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            bind(statement, values);
            statement.executeUpdate();
            try (var keys = statement.getGeneratedKeys()) {
                if (keys.next()) return keys.getLong(1);
                throw new SQLException("No generated key returned.");
            }
        }
    }
}
