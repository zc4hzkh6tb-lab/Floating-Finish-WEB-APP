-- Schnellzugriff: angepinnte Seiten je Nutzer
ALTER TABLE "User" ADD COLUMN "favorites" JSONB;
