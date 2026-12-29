
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../lib/flychess-rules.js";
import { createFlyStore } from "../lib/flychess.js";

const players = ["A", "B", "C", "D"].map((n, i) => ({ id: String(i), nickname: n }));
const punish = (text = "唱一首歌") => R.makeCellEffect("task", 0, text);
function move(game, from, dice) {
  game.turn = 0;
  game.status = "roll";
  game.task = null;
  game.players[0].pos = from;
  return R.rollSpiral(game, dice);
}

test("bulk lines parse movement, reroll and punishment cells", () => {
  const cases = [
    ["前進2格", "forward", 2], ["前進 2", "forward", 2], ["後退3格", "back", 3],
    ["退3格", "back", 3], ["12. 前進6格", "forward", 6], ["12) 後退1", "back", 1],
    ["重搖一次", "reroll", 0], ["重搖", "reroll", 0], ["再擲一次", "reroll", 0],
    ["12. 重骰一次", "reroll", 0], ["請唱一首歌", "task", 0],
    ["說出前進2格的理由", "task", 0], ["前進9格", "forward", 6],
  ];
  for (const [line, kind, steps] of cases) assert.deepEqual(R.parseCellEffect(line), { kind, steps }, line);
  for (const mode of ["multi-mix", "couple-simple", "trio-warm"]) {
    const board = R.defaultBoard(mode);
    const formatted = R.formatBulkTasks(board, mode);
    const parsed = R.parseBulkDraft(formatted, board.length);
    const round = R.normalizeBoard(mode, parsed.texts.map((text, i) =>
      R.isHotDiceMode(mode) && R.hotSpecialIndex(i) >= 0 ? board[i] : R.parseCellLine(text)));
    assert.deepEqual(round.map((c, i) => { const e=R.cellEffect(mode,i,c); return [e.kind,e.steps]; }),
      board.map((c, i) => { const e=R.cellEffect(mode,i,c); return [e.kind,e.steps]; }));
    assert.equal(R.formatBulkTasks(round, mode).split("\n").length, board.length);
  }
});

test("legacy cells fall back to fixed board metadata", () => {
  const mode = "multi-mix";
  const old = R.defaultBoard(mode).map(({text,label}) => ({text,label}));
  const game = R.createSpiralGame(players, mode, old);
  assert.deepEqual(R.cellEffect(mode, 5, game.board[5]), {kind:"back",steps:2,custom:false});
  assert.equal(Object.hasOwn(game.board[5], "back"), false);
  move(game, 4, 1);
  assert.equal(game.players[0].pos, 3);
  assert.equal(R.formatBulkTasks(old, mode).split("\n")[5], "6. 後退2格");
  for (const m of R.FLY_MODES.filter(m=>m.tasks)) {
    const b=R.defaultBoard(m.id);
    b.forEach((c,i)=>assert.equal(R.specialKind(m.id,i,b),R.specialKind(m.id,i)));
  }
});

test("convert backward cell to punishment and punishment to forward three", () => {
  const mode="multi-mix", board=R.defaultBoard(mode);
  const target=board.findIndex((c,i)=>i>0 && i<14 && R.specialKind(mode,i)==="task");
  assert.ok(target>0);
  board[5]=punish("分享今天的好事");
  board[target]=R.makeCellEffect("forward",3,"");
  const saved=R.normalizeBoard(mode,JSON.parse(JSON.stringify(board)));
  assert.equal(R.specialKind(mode,5,saved),"task");
  assert.deepEqual(saved[5],{text:"分享今天的好事",label:"",back:0,forward:0,reroll:false});
  assert.equal(R.specialKind(mode,target,saved),"forward");
  assert.equal(R.specialStep(mode,target,saved),3);
  assert.equal(saved[target].label,"前進3格");
});

test("movement and reroll use custom per-cell effects", () => {
  for (const mode of ["multi-mix","couple-simple","ktv"]) {
    const board=R.defaultBoard(mode).map(()=>punish());
    board[1]=R.makeCellEffect("forward",3);
    board[6]=R.makeCellEffect("back",4);
    board[10]=R.makeCellEffect("reroll");
    const game=R.createSpiralGame(players,mode,board);
    move(game,0,1); assert.equal(game.players[0].pos,4); assert.equal(game.reroll,false);
    move(game,5,1); assert.equal(game.players[0].pos,2); assert.equal(game.task.text,"唱一首歌");
    move(game,9,1); assert.equal(game.players[0].pos,10); assert.equal(game.reroll,true);
    R.resolveSpiral(game); assert.equal(game.turn,0); assert.equal(game.status,"roll");
    const legacy=R.defaultBoard(mode);
    const legacyReroll=legacy.findIndex((c,i)=>R.specialKind(mode,i)==="reroll");
    if(legacyReroll>0){
      legacy[legacyReroll]=punish("新的處罰");
      const g=R.createSpiralGame(players,mode,legacy);
      const startAt=R.gamePath(g).findIndex((c)=>c.kind!=="special"&&c.reg===legacyReroll-1);
      move(g,startAt,1);
      assert.equal(R.pathRegularNumber(g,g.players[0].pos),legacyReroll+1);
      assert.equal(g.reroll,false);
      assert.equal(g.task.text,"新的處罰");
    }
  }
});

test("online board accepts and normalizes custom effects and protects special cells", () => {
  const store=createFlyStore();
  const {session,room}=store.create({nickname:"主持"});
  const mode="multi-mix";
  store.setMode(room.code,session.playerId,mode);
  const board=R.defaultBoard(mode);
  board[1]={text:"x",forward:99};
  board[2]={text:"x",back:0.2};
  board[3]={text:"<a>"+"字".repeat(100),label:"一二三四五六七八九十",back:0,forward:0,reroll:false};
  board[4]={text:"x",reroll:true};
  board[17]={text:"特別處罰",forward:3};
  board[20]={text:"x",forward:"bad"};
  store.setBoard(room.code,session.playerId,{mode,board});
  const b=room.boards[mode];
  assert.equal(b[1].forward,6);
  assert.equal(b[2].back,1);
  assert.equal([...b[3].text].length,80);
  assert.equal([...b[3].label].length,8);
  assert.equal(b[3].text.includes("<"),false);
  assert.equal(b[4].reroll,true);
  assert.equal(R.specialKind(mode,17,b),"task");
  assert.equal(Object.hasOwn(b[17],"forward"),false);
  assert.equal(R.specialKind(mode,20,b),"task");
  store.setCell(room.code,session.playerId,{mode,cell:3,text:"改過的處罰",label:""});
  assert.equal(R.specialKind(mode,3,room.boards[mode]),"task");
  store.setCell(room.code,session.playerId,{mode,cell:1,reset:true});
  assert.equal(R.specialKind(mode,1,room.boards[mode]),R.specialKind(mode,1));
  const old=R.defaultBoard(mode).filter((c,i)=>R.hotSpecialIndex(i)<0);
  old[0]=R.makeCellEffect("forward",4);
  assert.equal(R.normalizeBoard(mode,old)[0].forward,4);
});
