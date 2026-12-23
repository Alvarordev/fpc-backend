import { BadRequestException } from '@nestjs/common';
import { patientChildrenPatch } from './patient-children';

describe('patientChildrenPatch', () => {
  it('keeps a confirmed answer even when the count is not indicated', () => {
    expect(patientChildrenPatch(true, null)).toEqual({
      childrenCount: null,
      hasChildrenWithoutCount: true,
    });
  });

  it.each([
    [undefined, 2, 2],
    [undefined, 0, 0],
    [undefined, null, null],
    [true, 3, 3],
    [false, undefined, 0],
  ])(
    'preserves count updates from old and new clients',
    (answer, count, expected) => {
      expect(patientChildrenPatch(answer, count)).toEqual({
        childrenCount: expected,
        hasChildrenWithoutCount: false,
      });
    },
  );

  it('leaves family data untouched when the input omits it', () => {
    expect(patientChildrenPatch(undefined, undefined)).toEqual({});
  });

  it.each([
    [true, 0],
    [false, 2],
  ])('rejects conflicting answers', (answer, count) => {
    expect(() => patientChildrenPatch(answer, count)).toThrow(
      BadRequestException,
    );
  });
});
