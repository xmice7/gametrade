import asyncio
import json
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

class OrderSSEBus:

    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[str]]] = defaultdict(set)

    async def publish(self, order_id: uuid.UUID | str, event_type: str, data: dict[str, Any]) -> None:
        key = str(order_id)
        payload = json.dumps(
            {
                "type": event_type,
                "order_id": key,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "data": data,
            },
            ensure_ascii=False,
        )
        for queue in list(self._subscribers.get(key, ())):
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            await queue.put(payload)

    async def subscribe(self, order_id: uuid.UUID | str) -> AsyncGenerator[str, None]:
        key = str(order_id)
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=100)
        self._subscribers[key].add(queue)
        try:
            yield f"event: connected\ndata: {json.dumps({'order_id': key})}\n\n"
            while True:
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield f"event: order_update\ndata: {msg}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            self._subscribers[key].discard(queue)
            if not self._subscribers[key]:
                self._subscribers.pop(key, None)

sse_bus = OrderSSEBus()
