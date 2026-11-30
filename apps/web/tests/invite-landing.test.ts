import assert from "node:assert/strict";
import { test } from "node:test";

import { inviteCodeSchema } from "@hp1/shared";

import { newInviteCode } from "../lib/events/invite.ts";
import { toInviteLanding } from "../lib/events/serialize.ts";

test("the invite landing payload has only title, city, time, organiser nickname, id and cancel state", () => {
  // A full event row plus organiser: everything a careless select could hand over.
  const wideRow = {
    id: "e1", organizerId: "u1", groupId: null, title: "Сбирка", description: "Тайно описание", startsAt: new Date("2026-12-05T17:30:00Z"),
    city: "София", neighborhood: "Лозенец", venueName: "У Пешо", exactAddress: "ул. Тайна 7, ет. 3", venueType: "домашна маса",
    approxLat: 42.6776, approxLng: 23.3248, maxAttendees: 6, isPrivate: true, manualApproval: true, friendsOnly: false,
    plannedFood: "", nonAlcoholicFriendly: true, seasonalTheme: "classic", coverImageUrl: null, inviteCode: "SECRETcode12",
    cancelledAt: null, organizerNickname: "Пешо", attendees: [{ nickname: "Гошо" }],
  };

  const out = toInviteLanding(wideRow);

  assert.deepEqual(Object.keys(out).sort(), ["city", "id", "isCancelled", "organizerNickname", "startsAt", "title"]);
  assert.deepEqual(out, {
    id: "e1", title: "Сбирка", city: "София", startsAt: "2026-12-05T17:30:00.000Z", organizerNickname: "Пешо", isCancelled: false,
  });
  const json = JSON.stringify(out);
  for (const secret of ["Тайна", "Лозенец", "У Пешо", "42.6776", "SECRETcode12", "Гошо", "Тайно описание"]) {
    assert.ok(!json.includes(secret), `landing payload leaks ${secret}`);
  }
  assert.equal(toInviteLanding({ ...wideRow, cancelledAt: new Date() }).isCancelled, true);
});

test("invite codes: generated codes pass, malformed ones fail", () => {
  for (let i = 0; i < 50; i++) assert.ok(inviteCodeSchema.safeParse(newInviteCode()).success);
  for (const bad of ["short1234", "x".repeat(33), "badcode-xxxxx", "abc def ghij", "../../etc/pw", "кирилица12345", ""]) {
    assert.equal(inviteCodeSchema.safeParse(bad).success, false, bad);
  }
});
