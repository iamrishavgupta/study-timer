export function createAmbientAudio() {
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  let volume = 0.45;

  const stop = () => {
    audio.pause();
  };

  const play = async (sound) => {
    const source = `/sound/${sound}.mp3`;
    if (!audio.src.endsWith(source)) {
      audio.src = source;
      audio.load();
    }
    await audio.play();
  };

  const setVolume = (nextVolume) => {
    volume = Math.min(1, Math.max(0, nextVolume));
    audio.volume = volume;
  };

  const destroy = () => {
    stop();
    audio.removeAttribute('src');
    audio.load();
  };

  return { destroy, play, setVolume, stop };
}