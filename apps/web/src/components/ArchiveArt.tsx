export function Arrow() {
  return (
    <svg className="m-arrow" aria-hidden="true" viewBox="0 0 16 16">
      <path d="M1 8h13m-6-6 6 6-6 6" />
    </svg>
  );
}

const paths = {
  cake: "M3 20v-8q0-2 2-2h14q2 0 2 2v8M2 20h20M3 14q3 4 6 0 3 4 6 0 3 4 6 0M8 10V6m8 4V6m-4 4V4",
  star: "M12 2l3 6.5 7 1-5 5 .9 7-5.9-3.4-6 3.4 1-7-5-5 7-1Z",
  flag: "M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  ticket: "M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4Zm13 0v2m0 4v2m0 4v2",
  time: "M3 12a9 9 0 1 0 2-6m-3-3v5h5m5-1v5l3 2",
  stage: "M4 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0Zm6 0V5l10-2v12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10 9l10-2",
  gallery: "M3 3h18v18H3ZM3 17l5-5 4 4 4-5 5 6M9 8a1 1 0 1 0-2 0 1 1 0 1 0 2 0Z",
  video: "M2 5h20v14H2Zm8 4 5 3-5 3Z",
  words: "M3 4h18v13H10l-6 4v-4H3Zm5 5h8m-8 4h5",
  book: "M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
