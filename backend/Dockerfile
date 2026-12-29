# syntax=docker/dockerfile:1
FROM maven:3.9.9-eclipse-temurin-21 AS builder
ARG SERVICE_NAME
WORKDIR /workspace

COPY pom.xml ./
COPY discovery-service/pom.xml discovery-service/pom.xml
COPY customer-plan-service/pom.xml customer-plan-service/pom.xml
COPY rate-limiter-service/pom.xml rate-limiter-service/pom.xml
COPY billing-service/pom.xml billing-service/pom.xml
COPY mock-target-service/pom.xml mock-target-service/pom.xml
COPY api-gateway/pom.xml api-gateway/pom.xml

RUN mvn -B -pl ${SERVICE_NAME} -am dependency:go-offline || true

COPY ${SERVICE_NAME}/src ${SERVICE_NAME}/src
RUN mvn -B -pl ${SERVICE_NAME} -am package -DskipTests && \
    cp ${SERVICE_NAME}/target/*.jar /workspace/app.jar

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S spring && adduser -S spring -G spring && apk add --no-cache curl
COPY --from=builder /workspace/app.jar app.jar
USER spring:spring
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
