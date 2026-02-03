FROM golang:1.23-alpine AS builder

WORKDIR /app
COPY main.go .
RUN go build -o cpu-burner main.go

FROM alpine:3.19

WORKDIR /app
COPY --from=builder /app/cpu-burner .

EXPOSE 6060

CMD ["./cpu-burner"]
