import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import crypto from "crypto";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3000;

app.use(express.static("public"));

const rooms = new Map();

function generateRoomCode() {
    let code;

    do {
        code = crypto
            .randomBytes(3)
            .toString("hex")
            .toUpperCase();
    } while (rooms.has(code));

    return code;
}

function send(socket, type, data = {}) {
    if (!socket) return;

    if (socket.readyState === 1) {
        socket.send(
            JSON.stringify({
                type,
                ...data
            })
        );
    }
}

function broadcast(room, type, data = {}) {
    for (const player of room.players) {
        send(player.socket, type, data);
    }
}

function createRoom() {

    const id = generateRoomCode();

    const room = {
        id,
        players: [],
        round: 0,
        scores: [0, 0],
        locked: true,
        timer: null
    };

    rooms.set(id, room);

    return room;
}

const challengeTypes = [
    "REFLEX",
    "TARGET",
    "MEMORY",
    "COINS",
    "BOMB",
    "CHAOS",
    "FAKE",
    "ROULETTE",
    "SUDDEN"
];

function randomChallenge() {

    return challengeTypes[
        Math.floor(
            Math.random() * challengeTypes.length
        )
    ];
}

function startRound(room) {

    if (room.players.length !== 2) {
        return;
    }

    if (room.round >= 7) {
        finishMatch(room);
        return;
    }

    room.round++;

    room.locked = false;

    const challenge = randomChallenge();

    const seed = Math.floor(
        Math.random() * 999999999
    );

    broadcast(room, "ROUND_START", {

        round: room.round,

        challenge,

        seed,

        scores: room.scores,

        players: room.players.map(player => ({
            id: player.id,
            name: player.name
        }))
    });

    clearTimeout(room.timer);

    room.timer = setTimeout(() => {

        if (room.locked) return;

        room.locked = true;

        broadcast(room, "ROUND_RESULT", {

            winner: -1,

            scores: room.scores,

            reason: "TIMEOUT"
        });

        setTimeout(() => {

            startRound(room);

        }, 2200);

    }, 9000);
}

function registerWinner(room, playerIndex, action) {

    if (room.locked) return;

    room.locked = true;

    clearTimeout(room.timer);

    room.scores[playerIndex]++;

    broadcast(room, "ROUND_RESULT", {

        winner: playerIndex,

        scores: room.scores,

        action
    });

    setTimeout(() => {

        startRound(room);

    }, 2200);
}

function finishMatch(room) {

    clearTimeout(room.timer);

    let winner = -1;

    if (room.scores[0] > room.scores[1]) {
        winner = 0;
    }

    if (room.scores[1] > room.scores[0]) {
        winner = 1;
    }

    broadcast(room, "MATCH_END", {

        winner,

        scores: room.scores
    });
}

wss.on("connection", socket => {

    socket.on("message", raw => {

        let message;

        try {

            message = JSON.parse(
                raw.toString()
            );

        } catch {

            return;
        }

        /*
        ==========================
        CREATE ROOM
        ==========================
        */

        if (message.type === "CREATE") {

            const room = createRoom();

            const player = {

                socket,

                index: 0,

                id: crypto
                    .randomBytes(4)
                    .toString("hex"),

                name:
                    String(
                        message.name ||
                        "PLAYER 1"
                    ).slice(0, 16)

            };

            room.players.push(player);

            socket.room = room;

            socket.playerIndex = 0;

            send(socket, "ROOM_CREATED", {

                code: room.id,

                playerIndex: 0,

                name: player.name
            });

            return;
        }

        /*
        ==========================
        JOIN ROOM
        ==========================
        */

        if (message.type === "JOIN") {

            const code = String(
                message.code || ""
            ).toUpperCase();

            const room = rooms.get(code);

            if (!room) {

                send(socket, "ERROR", {

                    message:
                        "No encontramos esa sala."
                });

                return;
            }

            if (room.players.length >= 2) {

                send(socket, "ERROR", {

                    message:
                        "Esta sala ya está llena."
                });

                return;
            }

            const player = {

                socket,

                index: 1,

                id: crypto
                    .randomBytes(4)
                    .toString("hex"),

                name:
                    String(
                        message.name ||
                        "PLAYER 2"
                    ).slice(0, 16)

            };

            room.players.push(player);

            socket.room = room;

            socket.playerIndex = 1;

            send(socket, "ROOM_JOINED", {

                code: room.id,

                playerIndex: 1,

                name: player.name
            });

            broadcast(room, "PLAYERS_READY", {

                players: room.players.map(player => ({

                    index: player.index,

                    name: player.name

                }))
            });

            setTimeout(() => {

                startRound(room);

            }, 1800);

            return;
        }

        /*
        ==========================
        ACTION
        ==========================
        */

        if (message.type === "ACTION") {

            const room = socket.room;

            if (!room) return;

            registerWinner(
                room,
                socket.playerIndex,
                message.action || "UNKNOWN"
            );

            return;
        }

        /*
        ==========================
        REMATCH
        ==========================
        */

        if (message.type === "REMATCH") {

            const room = socket.room;

            if (!room) return;

            room.round = 0;

            room.scores = [0, 0];

            room.locked = true;

            broadcast(room, "REMATCH_WAITING");

            setTimeout(() => {

                startRound(room);

            }, 1200);

            return;
        }
    });

    socket.on("close", () => {

        const room = socket.room;

        if (!room) return;

        clearTimeout(room.timer);

        room.players =
            room.players.filter(
                player =>
                    player.socket !== socket
            );

        broadcast(room, "PLAYER_LEFT");

        if (room.players.length === 0) {

            rooms.delete(room.id);

        }

    });

});

app.get("/", (request, response) => {

    response.sendFile(
        process.cwd() +
        "/public/index.html"
    );

});

server.listen(PORT, () => {

    console.log(
        `DUEL running on port ${PORT}`
    );

});