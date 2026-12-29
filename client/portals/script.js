/** Load the code of a game site. */
export const script = src =>
  new Promise((done, fail) =>
    document.head.append(Object.assign(document.createElement('script'), { src, onload: done, onerror: fail })),
  );
