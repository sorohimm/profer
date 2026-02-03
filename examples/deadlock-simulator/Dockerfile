FROM golang:1.23-alpine AS builder

WORKDIR /app
COPY main.go .
RUN go build -o deadlock-simulator main.go

FROM alpine:3.19

WORKDIR /app
COPY --from=builder /app/deadlock-simulator .

EXPOSE 6060

CMD ["./deadlock-simulator"]
