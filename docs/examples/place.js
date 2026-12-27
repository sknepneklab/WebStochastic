export default {
  id: 'place',
  label: 'Noise that depends on place',
  scene: {
    system: { beads: 8000, low: -1, high: 1, start: 'even' },
    landscape: { shape: 'flat' },
    noise: { where: 'slope', contrast: 0.7, rule: 'ito' },
    method: { step: 0.001, speed: 6 },
  },
  guide: {
    intro: 'The ground is flat, but the noise is strong at the right and weak at the left. Where will the beads be? This question has divided physicists for decades.',
    sections: [
      {
        title: 'Three answers',
        body: ['A bead moves while it is pushed. So how strong is the push: as strong as where the step <b>begins</b>, in the <b>middle</b>, or where it <b>ends</b>? For very short steps one would think that it does not matter. It does.'],
        tries: [
          { label: 'Where it begins: Itô', set: { 'noise.rule': 'ito' } },
          { label: 'In the middle: Stratonovich', set: { 'noise.rule': 'stratonovich' } },
          { label: 'Where it ends', set: { 'noise.rule': 'third' } },
        ],
      },
      {
        title: 'What happens',
        list: [
          '<b>Itô</b>: beads collect where it is quiet. The density is proportional to 1/<i>D</i>(<i>x</i>).',
          '<b>Stratonovich</b>: they do the same, but less: 1/√<i>D</i>(<i>x</i>).',
          '<b>The third rule</b>: they spread evenly.',
        ],
      },
      {
        title: 'Who is right?',
        body: ['Everybody, but about different things. A bead close to a wall in water moves less, and still its equilibrium must not depend on that: this is the third rule. If the noise comes from outside and has a very short memory, it is Stratonovich. If something decides about its next step by what it knows now, as a price on the market, it is Itô. The equation alone cannot tell.'],
        tries: [{ label: 'Quiet in the middle, Itô', set: { 'noise.where': 'middle', 'noise.rule': 'ito' } }, { label: 'Quiet at the left, Itô', set: { 'noise.where': 'slope', 'noise.rule': 'ito' } }],
      },
    ],
    references: ['vankampen1981', 'volpe2016'],
  },
};
