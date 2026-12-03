import { z } from "zod";
export const voteCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("start"),allowance:z.number().int().min(1).max(10),allowViewers:z.boolean()}),
 z.strictObject({action:z.enum(["close","reset"]),roundId:z.uuid()}),
 z.strictObject({action:z.literal("vote"),roundId:z.uuid(),objectId:z.uuid(),selected:z.boolean()}),
]);
export const voteStatusSchema=z.object({roundId:z.uuid().nullable(),state:z.enum(["idle","open","closed"]),allowance:z.number().int().min(1).max(10),allowViewers:z.boolean(),eligibleIds:z.array(z.uuid()).max(1000),ownVotes:z.array(z.uuid()).max(10),totals:z.record(z.uuid(),z.number().int().nonnegative()),canManage:z.boolean(),canVote:z.boolean()});
export type VoteStatus=z.infer<typeof voteStatusSchema>;
