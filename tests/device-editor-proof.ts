import assert from "node:assert/strict";
import { deviceEditorCases } from "./device-editor-cases.ts";
import {
  selectDeviceCases,
  isDeviceShard,
  type NativeSuite,
} from "./native-suite.ts";

/** Accept only the exact finished case indexes in the shard with no missing or duplicate case. */
export function verifyDeviceProof(suite: NativeSuite, proof: unknown) {
  assert(isDeviceShard(suite), "Expected a device editor shard");
  assert.deepEqual(
    proof,
    {
      suite,
      completed: selectDeviceCases(suite, deviceEditorCases).map(
        ({ index }) => index,
      ),
    },
    "Incomplete or mismatched device editor proof",
  );
}
