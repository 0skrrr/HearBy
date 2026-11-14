export function mixDown(channels: readonly Float32Array[]): Float32Array {
  const [first] = channels;
  if (!first) {
    return new Float32Array(0);
  }
  if (channels.length === 1) {
    return first;
  }
  const output = new Float32Array(first.length);
  for (const channel of channels) {
    for (let i = 0; i < output.length; i += 1) {
      output[i] = output[i]! + channel[i]! / channels.length;
    }
  }
  return output;
}
