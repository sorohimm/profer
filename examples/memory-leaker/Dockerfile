FROM golang:1.23-alpine AS builder

WORKDIR /app
COPY main.go .
RUN go build -o memory-leaker main.go

FROM alpine:3.19

WORKDIR /app
COPY --from=builder /app/memory-leaker .

EXPOSE 6060

CMD ["./memory-leaker"]
