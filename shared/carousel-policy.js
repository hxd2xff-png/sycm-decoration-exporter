(() => {
  const DEFAULT = Object.freeze({
    mergeTouchpoints: true,
    standaloneTouchpoints: true
  });

  const normalize = (value = {}) => ({
    mergeTouchpoints: value?.mergeTouchpoints !== false,
    standaloneTouchpoints: value?.standaloneTouchpoints !== false
  });

  const effective = (value) => {
    const normalized = normalize(value);
    return {
      mergeTouchpoints: normalized.mergeTouchpoints,
      standaloneTouchpoints: normalized.mergeTouchpoints
        ? true
        : normalized.standaloneTouchpoints
    };
  };

  const equals = (left, right) => {
    const a = effective(left);
    const b = effective(right);
    return a.mergeTouchpoints === b.mergeTouchpoints &&
      a.standaloneTouchpoints === b.standaloneTouchpoints;
  };

  const isDefault = (value) => equals(value, DEFAULT);

  globalThis.SycmCarouselPolicy = { DEFAULT, normalize, effective, equals, isDefault };
})();
