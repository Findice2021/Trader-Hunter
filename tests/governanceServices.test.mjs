import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GMHandoverService } from '../js/services/GMHandoverService.js';
import { PlayerKickService } from '../js/services/PlayerKickService.js';
import { RoomInviteService } from '../js/services/RoomInviteService.js';

describe('Governance & Invite Services', () => {
  it('GMHandoverService filters eligible players and picks next Player_N name', () => {
    const members = {
      gm1: { role: 'game_master', displayName: 'GM' },
      p1: { role: 'player', displayName: 'Player_1', portfolio: { cash: 15000 } },
      p2: { role: 'player', displayName: 'Player_3', portfolio: { cash: 20000 } }
    };
    const eligible = GMHandoverService.getEligiblePlayers(members, 'gm1');
    assert.equal(eligible.length, 2);
    assert.equal(GMHandoverService.getNextAvailablePlayerName(members), 'Player_2');
  });

  it('PlayerKickService builds complete atomic purge updates', () => {
    const roomData = {
      members: {
        gm1: { role: 'game_master', displayName: 'GM' },
        u1: { role: 'player', displayName: 'Bob', sessionToken: 'tok_1' }
      },
      savedMembers: {
        tok_1: { uid: 'u1' },
        tok_2: { uid: 'u2' }
      },
      pendingOrders: {
        ord1: { uid: 'u1' },
        ord2: { uid: 'u2' }
      }
    };

    const updates = PlayerKickService.buildKickPurgeUpdates(roomData, 'u1');
    assert.equal(updates['members/u1'], null);
    assert.equal(updates['savedMembers/tok_1'], null);
    assert.equal(updates['savedMembers/tok_2'], undefined);
    assert.equal(updates['pendingOrders/ord1'], null);
    assert.equal(updates['pendingOrders/ord2'], undefined);
    assert.equal(updates['kickedMembers/u1'].reason, 'GM_KICKED');
  });

  it('RoomInviteService builds clean invite URLs and validates room codes', () => {
    const invite = RoomInviteService.buildInviteUrl('https://findice.app/?openExternalBrowser=1#hash', 'ab12');
    assert.equal(invite, 'https://findice.app/?room=AB12');
    assert.equal(RoomInviteService.parseRoomCode('?room=xy99'), 'XY99');
    assert.equal(RoomInviteService.parseRoomCode('?room=TOOLONG1'), null);
    assert.equal(RoomInviteService.parseRoomCode('?room=bad!'), null);
  });
});
