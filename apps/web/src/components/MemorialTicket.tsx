import ticketStyles from "./MemorialTicket.module.css";

export { ticketStyles };

export function MemorialTicket({ lazy = false }: { lazy?: boolean }) {
  return (
    <img
      className={ticketStyles.paper}
      src="/memorial-ticket.svg"
      loading={lazy ? "lazy" : "eager"}
      width="1000"
      height="396"
      alt="SNH48星梦剧院，作品展演：李婷。上海虹口区嘉兴路267号，普通座票，8排16座，票价118，日期0605，时间19:30。"
    />
  );
}
