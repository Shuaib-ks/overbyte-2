/* The bigger picture in numbers: move a little public money from treating illness to stopping the waste behind it.
   This is arithmetic on a goal, not a forecast. */
export function upstream({ budget, movePct, savePct }) {
  const round = (n) => Math.round(n * 100) / 100;
  const put = round(budget * movePct / 100), back = round(budget * savePct / 100);
  return { put, back, treating: round(budget - back), free: round(back - put), perRupee: movePct ? round(savePct / movePct) : 0 };
}
