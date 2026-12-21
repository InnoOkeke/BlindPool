import { concatHex, getCreate2Address, keccak256, numberToHex, toHex, type Address, type Hex } from 'viem';
import { BSC_TESTNET } from './contracts';

export const FLAP_TOKEN_IMPL = '0x7777c57ff7dc441c1715b2e36fa581c48B782222' as Address;

const INIT_CODE = concatHex([
  '0x3d602d80600a3d3981f3363d3d373d3d3d363d73',
  FLAP_TOKEN_IMPL,
  '0x5af43d82803e903d91602b57fd5bf3',
]);
const BYTECODE_HASH = keccak256(INIT_CODE);

/**
 * Mines a Flap Pool Launch CREATE2 salt whose predicted token address ends in `0x7777`.
 * Yields periodically via setTimeout(0) so the browser UI stays responsive.
 */
export async function mineFlapVanitySaltInBrowser(
  seedLabel: string,
  onProgress?: (attempts: number) => void,
): Promise<{ salt: Hex; predictedToken: Address; attempts: number }> {
  const seed = keccak256(toHex(`${seedLabel}-${Date.now()}-${Math.random()}`));
  const batchSize = 4000;

  for (let start = 1; start <= 1_500_000; start += batchSize) {
    const end = start + batchSize;
    for (let i = start; i < end; i++) {
      const salt = keccak256(concatHex([seed, numberToHex(i, { size: 32 })]));
      const predicted = getCreate2Address({
        from: BSC_TESTNET.flapPortal,
        salt,
        bytecodeHash: BYTECODE_HASH,
      });
      if (predicted.toLowerCase().endsWith('7777')) {
        return { salt, predictedToken: predicted, attempts: i };
      }
    }
    onProgress?.(end);
    await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error('Could not find a 0x7777 vanity salt in time. Please try again.');
}
