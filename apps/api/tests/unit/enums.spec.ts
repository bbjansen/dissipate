import { describe, it, expect } from 'vitest';
import { PlatformType } from '../../../../libs/domain/src/enums/platform-type.enum';
import { ObservationTypeEnum } from '../../../../libs/domain/src/enums/observation-type.enum';

describe('Domain Enums', () => {
  it('PlatformType includes x_twitter', () => {
    expect(PlatformType.X_TWITTER).toBe('x_twitter');
  });
  it('ObservationTypeEnum includes post', () => {
    expect(ObservationTypeEnum.POST).toBe('post');
  });
});
