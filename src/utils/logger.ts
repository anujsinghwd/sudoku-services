import winston from "winston";

const { combine, timestamp, colorize, printf, json } = winston.format;

const consoleFormat = printf(({ level, message, timestamp }) => {
    return `${timestamp} [${level}]: ${message}`;
});

const logger = winston.createLogger({
    level: process.env.NODE_ENV === "production" ? "info" : "debug",
    format: combine(timestamp({ format: "YYYY-MM-DD HH:mm:ss" }), json()),
    transports: [
        new winston.transports.Console({
            format: combine(
                colorize(),
                timestamp({ format: "HH:mm:ss" }),
                consoleFormat
            ),
        }),
    ],
});

export default logger;
