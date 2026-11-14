const LONGEST_REPEATED_RUN_WORDS = 12;
const SHORTEST_OVERLAP_WORDS = 2;

const wordKey = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

const sameRun = (keys, first, second, length) => {
  for (let offset = 0; offset < length; offset++) {
    if (keys[first + offset] !== keys[second + offset]) return false;
  }
  return true;
};

export function collapseRepeats(text) {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  let keys = words.map(wordKey);
  let changed = true;
  while (changed) {
    changed = false;
    for (let length = 1; length <= Math.min(LONGEST_REPEATED_RUN_WORDS, Math.floor(words.length / 2)) && !changed; length++) {
      for (let start = 0; start + 2 * length <= words.length; start++) {
        if (!keys[start] || !sameRun(keys, start, start + length, length)) continue;
        let copies = 1;
        while (start + (copies + 1) * length <= words.length && sameRun(keys, start, start + copies * length, length)) copies++;
        if (length === 1 && copies < 3) continue;
        words.splice(start + length, (copies - 1) * length);
        keys = words.map(wordKey);
        changed = true;
        break;
      }
    }
  }
  return words.join(" ");
}

export function appendWithoutRepeat(existing, addition) {
  const added = collapseRepeats(addition);
  if (!added) return existing;
  if (!existing) return added;
  const oldWords = existing.split(" ");
  const newWords = added.split(" ");
  const oldKeys = oldWords.map(wordKey);
  const newKeys = newWords.map(wordKey);
  for (let overlap = Math.min(oldKeys.length, newKeys.length); overlap >= 1; overlap--) {
    if (overlap < SHORTEST_OVERLAP_WORDS && overlap < newKeys.length) break;
    if (sameRun([...oldKeys.slice(-overlap), ...newKeys], 0, overlap, overlap)) {
      const rest = newWords.slice(overlap).join(" ");
      return rest ? collapseRepeats(`${existing} ${rest}`) : existing;
    }
  }
  return collapseRepeats(`${existing} ${added}`);
}
