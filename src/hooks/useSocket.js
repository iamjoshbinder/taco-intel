import { useEffect, useRef, useState, useCallback } from "react";
import { io } from "socket.io-client";

export function useSocket() {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const [lastAlert, setLastAlert] = useState(null);
  const [stateUpdate, setStateUpdate] = useState(null);
  const [quotes, setQuotes] = useState(new Map());
  const [vix, setVix] = useState(null);

  useEffect(() => {
    const socket = io(window.location.origin, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    // Real-time quote updates from Finnhub WS
    socket.on("quote", (quote) => {
      setQuotes((prev) => {
        const next = new Map(prev);
        next.set(quote.symbol, quote);
        return next;
      });
    });

    // Market snapshot on connect
    socket.on("marketSnapshot", (allQuotes) => {
      setQuotes((prev) => {
        const next = new Map(prev);
        for (const q of allQuotes) {
          next.set(q.symbol, q);
        }
        return next;
      });
    });

    // VIX updates
    socket.on("vix", (vixData) => {
      setVix(vixData);
    });

    // Event + alert handlers
    socket.on("newEvent", (event) => {
      setLastEvent(event);
      if (Notification.permission === "granted") {
        new Notification(`TACO INTEL: ${event.type} Event`, {
          body: event.text.slice(0, 100),
        });
      }
    });

    socket.on("newAlert", (alert) => {
      setLastAlert(alert);
      if (Notification.permission === "granted") {
        new Notification(`TACO ALERT: ${alert.type}`, {
          body: alert.message.slice(0, 100),
        });
      }
    });

    socket.on("stateUpdate", (state) => setStateUpdate(state));

    return () => socket.disconnect();
  }, []);

  const requestNotifications = useCallback(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  return { connected, lastEvent, lastAlert, stateUpdate, quotes, vix, requestNotifications };
}
