"use client";

import Link from "@/components/AlbumLink";
import { useEffect, useRef, useState } from "react";
import { Portrait } from "@/components/Portrait";
import { MemorialTicket } from "@/components/MemorialTicket";
import { memorialTitle, ticketMessage } from "@/lib/memorial";
import { StarField } from "./StarField";
import styles from "./memorial.module.css";

export function Memorial() {
  const [scene, setScene] = useState<"ticket" | "entering" | "stars">("ticket");
  const ticket = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const returned = useRef(false);

  useEffect(() => {
    if (scene === "stars") back.current?.focus({ preventScroll: true });
    if (scene === "ticket" && returned.current)
      ticket.current?.focus({ preventScroll: true });
  }, [scene]);

  const inSky = scene === "stars";
  return (
    <section
      className={styles.scene}
      data-scene={scene}
      aria-label={memorialTitle}
    >
      <Link className={styles.home} href="/" prefetch={false}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M21 12H3m7-7-7 7 7 7" />
        </svg>
        返回首页
      </Link>
      {inSky ? (
        <>
          <button
            ref={back}
            className={styles.back}
            onClick={() => {
              returned.current = true;
              setScene("ticket");
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6ZM15 5v3m0 2v4m0 2v3" />
            </svg>
            返回门票
          </button>
          <StarField />
        </>
      ) : (
        <div className={styles.entrance}>
          <Portrait name="midnight" className={styles.backdrop} decorative eager sizes="(max-width: 680px) 100vw, 54vw" />
          <div className={styles.ticketFrame}>
            <button
              type="button"
              ref={ticket}
              className={styles.ticket}
              onClick={() => setScene("entering")}
              aria-label="轻触门票入场，查看粉丝星海"
              aria-describedby="ticket-description"
            >
              <span id="ticket-description">
                <MemorialTicket />
                {scene === "entering" && (
                  <span
                    className={styles.curtain}
                    onAnimationEnd={() => setScene("stars")}
                  />
                )}
              </span>
            </button>
          </div>
          <h1 className={styles.message}>{ticketMessage}</h1>
          <button
            className={styles.hint}
            onClick={() => ticket.current?.click()}
          >
            <svg
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M7 10a5 5 0 1 1 9-3M10 15V7a1.6 1.6 0 0 1 3.2 0v5l1-.5a1.7 1.7 0 0 1 2.4 1.1 1.7 1.7 0 0 1 2.6 1.2c1.5-.3 2.1.6 2 2L20 22h-9l-6-7c-1.2-1.7.5-3.4 2.1-2.2Z" />
            </svg>
            轻触门票入场
          </button>
        </div>
      )}
      <small className={styles.credit}>李婷个人站 · 非官方</small>
    </section>
  );
}
