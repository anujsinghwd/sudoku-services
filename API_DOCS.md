# API Documentation — Sudoku Multiplayer Service

## 1. Global Response Format

**Success:**
```json
{ "success": true, "message": "...", "data": { ... } }
```
**Error:**
```json
{ "success": false, "message": "...", "error": null }
```

---

## 2. REST API Endpoints

### Authentication (`/api/auth`)
> Auth routes are rate-limited to **20 requests / 15 min**.

| Method | Endpoint | Auth | Body |
|--------|----------|------|------|
| POST | `/api/auth/register` | No | `{ username, email, password }` |
| POST | `/api/auth/login` | No | `{ email, password }` |
| POST | `/api/auth/refresh` | No | `{ refreshToken }` |
| POST | `/api/auth/logout` | ✅ Bearer | — |

**Register/Login Response:**
```json
{
  "user": { "id", "username", "email", "rating", "gamesPlayed", "gamesWon", "avatarUrl" },
  "accessToken": "ey... (15min)",
  "refreshToken": "ey... (30d)"
}
```
> Store `accessToken` for API calls and `refreshToken` for renewal. Call `/refresh` when you receive a 401 with "Token expired".

---

### Users (`/api/users`)
All endpoints require `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/me` | My profile |
| GET | `/api/users/leaderboard` | Top 50 by rating |
| GET | `/api/users/search?q=<name>` | Search users by username |
| GET | `/api/users/:id` | Public profile + friends |
| PUT | `/api/users/me` | Update `avatarUrl`, `username` |

---

### Games (`/api/games`)
All endpoints require `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/games/history?page=1&limit=20` | My completed game history |
| GET | `/api/games/:gameId` | Fetch a game by ID |
| POST | `/api/games` | Create a private game |
| POST | `/api/games/:gameId/complete` | Mark game complete (trigger from UI if needed) |

**POST /api/games Body:** `{ "opponentId": "...", "difficulty": "easy" | "medium" | "hard" }`

---

### Friends (`/api/friends`)
All endpoints require `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/friends` | My friends list (with online status) |
| GET | `/api/friends/requests/pending` | Pending incoming requests |
| GET | `/api/friends/requests/sent` | My sent requests |
| POST | `/api/friends/request` | Send request `{ "receiverId": "..." }` |
| PUT | `/api/friends/request/:requestId/accept` | Accept request |
| PUT | `/api/friends/request/:requestId/reject` | Reject request |
| DELETE | `/api/friends/:friendId` | Unfriend |

---

### Matchmaking (`/api/matchmaking`)
REST fallback for queue management (primary flow is via WebSocket).

| Method | Endpoint | Body |
|--------|----------|------|
| POST | `/api/matchmaking/join` | `{ "difficulty": "easy" }` |
| POST | `/api/matchmaking/leave` | `{ "difficulty": "easy" }` |

### Health Check
`GET /health` — Returns server status and environment (no auth required).

---

## 3. WebSocket Events

### Connection
```javascript
import { io } from "socket.io-client";

const socket = io("http://localhost:5001", {
  auth: { token: "<accessToken>" }
});
```
> Use `accessToken` (not refresh token). The socket middleware validates it and disconnects on expiry.

---

### Phase A: Matchmaking

#### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `joinQueue` | `{ difficulty }` | Enter matchmaking queue |
| `leaveQueue` | `{ difficulty }` | Exit queue |

#### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `queueJoined` | `{ message, queuePosition, difficulty }` | Queued, waiting |
| `queueLeft` | `{ message }` | Removed from queue |
| `matchFound` | `{ gameId, opponent: { id, username, rating, avatarUrl } }` | Match found → navigate to game board |
| `matchmakingError` | `{ message }` | Error (already in queue, etc.) |

> **Matching Logic:** Rating tolerance starts at ±100 and expands by ±50 every 20 seconds, capped at ±400. Stale entries (>5min) are automatically removed.

---

### Phase B: Gameplay

#### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `joinGame` | `{ gameId }` | Join game room. Triggers `gameStart` when both players are in. |
| `makeMove` | `{ gameId, row, col, value }` | Submit a move (0-indexed, value 1-9) |
| `surrender` | `{ gameId }` | Concede — opponent wins |
| `chatMessage` | `{ gameId, message }` | Send in-game chat (max 200 chars) |
| `requestRematch` | `{ gameId, difficulty }` | Request a rematch |
| `acceptRematch` | `{ gameId, opponentId, difficulty }` | Accept rematch → creates new game |

#### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `waitingForOpponent` | `{ message }` | Only one player in room |
| `playerJoined` | `{ userId, connectedPlayers }` | Opponent entered room |
| `gameStart` | `{ gameId, board, difficulty, players, startedAt }` | Both players connected, board delivered |
| `gameState` | `{ gameId, board, currentState, difficulty, players, status }` | Full state resync (on reconnect) |
| `moveMade` | `{ userId, row, col, value, correct, score, mistakes }` | Broadcast to both players after every move |
| `playerCompleted` | `{ userId, score, mistakes }` | A player filled the board |
| `gameOver` | `{ winnerId, reason?, winnerRatingDelta, loserRatingDelta, players, duration }` | Game ended |
| `opponentDisconnected` | `{ userId, reconnectWindowMs }` | Opponent lost connection (30s grace) |
| `chatMessage` | `{ userId, message, timestamp }` | Relayed chat message |
| `rematchRequested` | `{ fromUserId, gameId, difficulty }` | Opponent wants a rematch |
| `gameError` | `{ message }` | Non-fatal game error |
| `moveError` | `{ message }` | Illegal move attempt |

> **Reconnection:** If a player disconnects, a 30-second grace period starts. If they reconnect within that window (`joinGame` again), they receive a `gameState` resync and the game continues. After 30s the opponent wins and `gameOver` is emitted.

---

### Phase C: Friends (Real-Time)

#### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `sendFriendRequest` | `{ receiverId }` | Send real-time friend request |
| `respondFriendRequest` | `{ requestId, accept: boolean }` | Accept or reject |
| `challengeFriend` | `{ friendId, difficulty }` | Invite friend to private game |
| `acceptChallenge` | `{ challengerId, difficulty }` | Accept → creates private game |
| `declineChallenge` | `{ challengerId }` | Decline invite |

#### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `friendRequestReceived` | `{ requestId, fromUser }` | Real-time request notification |
| `friendRequestSent` | `{ message, receiverId }` | Confirmation to sender |
| `friendRequestAccepted` | `{ by: { id, username, ... } }` | Notify original sender |
| `friendOnline` | `{ userId }` | A friend connected |
| `friendOffline` | `{ userId }` | A friend disconnected |
| `challengeReceived` | `{ fromUser, difficulty }` | Incoming game challenge |
| `challengeSent` | `{ to, difficulty }` | Challenge sent confirmation |
| `challengeDeclined` | `{ by: userId }` | Friend declined challenge |
| `matchFound` (private) | `{ gameId, opponent }` | Private game created → navigate to board |
| `friendError` | `{ message }` | Error in friend operation |
