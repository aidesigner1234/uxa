import { api, ask } from "./common.js";

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ids=['topic','bg','rqs','target'];
const KEY='ig.v1';
const val=id=>$(id).value.trim()||'';
const radio=n=>document.querySelector(`input[name=${n}]:checked`).value;
const setRadio=(n,v)=>{const el=document.querySelector(`input[name=${n}][value="${v}"]`);if(el)el.checked=true};

function save(){try{const o={};ids.forEach(i=>o[i]=$(i).value);['kind','dur','mode'].forEach(n=>o[n]=radio(n));localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}}
function load(){try{const o=JSON.parse(localStorage.getItem(KEY)||'null');if(!o)return;ids.forEach(i=>{if(typeof o[i]==='string')$(i).value=o[i]});['kind','dur','mode'].forEach(n=>setRadio(n,o[n]))}catch(e){}}

function input(){
  const ph=id=>$(id).placeholder.replace(/^예:\s*/,'');
  const useEx=!val('topic');
  const rqRaw=(val('rqs')||'').split('\n').map(s=>s.replace(/^\s*(?:[-*•·]|\d+[.)]|RQ\s*\d+[:.]?)\s*/i,'').trim()).filter(Boolean);
  return{
    topic:val('topic')||ph('topic'),bg:val('bg')||(useEx?ph('bg'):''),
    target:val('target')||ph('target'),
    rqs:rqRaw,example:useEx,kind:radio('kind'),dur:+radio('dur'),mode:radio('mode')
  };
}

function suggestRQ(c){
  const t=c.topic;
  return c.kind==='exp'?[
    `참가자는 ‘${t}’와 관련해 실제로 어떤 행동을 하며, 그 행동은 어떤 계기로 시작되는가?`,
    `그 과정에서 가장 곤란한 순간은 언제이고, 참가자는 그 순간을 어떻게 우회하는가?`,
    `참가자가 이 경험에서 지키려는 기준이나 가치는 무엇인가?`
  ]:[
    `‘${t}’에서 우리가 세운 핵심 가설이 참가자의 최근 실제 행동에서 확인되는가?`,
    `가설과 어긋나는 사례(반증)는 어떤 상황에서 나타나는가?`,
    `참가자가 현재 방식을 바꾸지 않는 데 작용하는 전환 비용은 무엇인가?`
  ];
}

function flow(c){
  const p=c.dur===60?[5,3,5,40,5,2]:[4,2,4,30,4,1];
  const names=['라포 형성','동의·녹음 안내','워밍업','본 질문 블록','클로징','버퍼'];
  const memo=[
    '자기소개, 오늘 목적. “정답은 없어요. 저희가 배우는 시간이에요.”',
    '아래 안내 문구를 읽고 녹음 동의를 확인한 뒤 녹음 시작',
    '넓고 편한 질문으로 말문 열기, 답변 길이 가늠',
    '주제 블록 순서대로. 블록마다 요약 확인',
    '덧붙일 말, 빠진 질문 확인, 리워드 안내와 감사 인사',
    '시간이 넘친 블록 흡수, 남으면 마지막 블록 보충'
  ];
  if(c.mode==='on'){memo[0]='오디오·화면 공유 확인 후 자기소개. “천천히 생각하셔도 됩니다.”'}
  let t=0;return p.map((m,i)=>{const r={name:names[i],min:m,start:t,memo:memo[i],key:i===3};t+=m;return r});
}

function blockMins(c){return c.dur===60?[12,10,10,8]:[11,10,9]}
function blocks(c,rqs){
  const t=c.topic;
  const E=[
    {name:'최근 경험 재구성',how:'인지적 재연',qs:[
      {q:`가장 최근에 ‘${t}’와 관련된 일을 했던 때를 떠올려 주세요. 그날 어떤 상황이었는지 처음부터 이야기해 주세요.`,why:'일반론 대신 최근의 구체적 사건 하나를 재구성',p:['그 직전에는 무엇을 하고 계셨어요?','그다음엔요?',c.mode==='on'?'그때 쓴 화면을 공유해서 보여 주실 수 있을까요?':'그때 쓴 화면이나 물건을 지금 보여 주실 수 있을까요?']},
      {q:'그 일을 하면서 함께 쓰신 다른 도구나 방법이 있다면 이야기해 주세요.',why:'생태계와 대체재 파악',p:['예를 들면요?','그건 어떤 순간에 꺼내세요?']}]},
    {name:'곤란했던 순간',how:'결정적 사건 기법',qs:[
      {q:`‘${t}’와 관련해 가장 곤란했던 한 번을 떠올려 주세요. 무슨 일이 있었나요?`,why:'평균이 아닌 극단 경험',p:['그때 어떤 기분이었어요?','그 상황을 어떻게 넘기셨어요?','조금 더 자세히요?']},
      {q:'그만두거나 다른 방법으로 바꿀까 생각하신 적이 있다면, 그때 이야기를 들려주세요.',why:'전환 비용과 계속하는 이유',p:['그래도 계속하신 데는 어떤 점이 작용했나요?','그 이야기를 주변에 하신 적이 있어요?']},
      {q:'반대로 ‘이번엔 잘 됐다’ 싶었던 순간은 언제였나요?',why:'반대 극단으로 성공 조건 확인',p:['그때는 무엇이 달랐어요?','그다음엔요?'],only60:true}]},
    {name:'기대와 가치',how:'래더링',qs:[
      {q:'지금 방식에서 딱 하나만 바꿀 수 있다면 무엇을 바꾸고 싶으세요?',why:'속성에서 출발해 결과와 가치로',p:['그게 바뀌면 무엇이 달라지나요?','그게 달라지는 건 어떤 점에서 중요하세요?']},
      {q:`‘${t}’를 잘한다는 건 어떤 상태라고 생각하세요?`,why:'참가자의 성공 기준',p:['예를 들면요?','그 기준은 언제부터 생겼어요?']}]},
    {name:'선택과 결정',how:'의사결정 재구성',qs:[
      {q:'지금 방식을 고르기 전에 마지막까지 고민한 다른 방법이 있었나요?',why:'비교 대상과 결정 기준',p:['결정에 가장 영향을 준 사람이나 요소는 무엇이었어요?','어떤 점 때문에 결국 그쪽을 고르셨어요?']}]}
  ];
  const V=[
    {name:'현재 행동 확인',how:'인지적 재연',qs:[
      {q:`가장 최근에 ‘${t}’와 관련된 일을 하신 과정을 단계별로 보여 주시면서 설명해 주세요.`,why:'말이 아닌 행동 증거로 가설 확인',p:['그 단계에서 무엇을 보고 그렇게 판단하셨어요?','그다음엔요?','그 단계에서 멈칫한 곳이 있었나요?']}]},
    {name:'가설 관련 사건',how:'결정적 사건 기법',qs:[
      {q:'그 과정에서 멈추거나 되돌아간 순간이 있었다면, 그때를 처음부터 이야기해 주세요.',why:'가설이 말하는 문제가 실제로 일어나는지',p:['그때 어떤 기분이었어요?','그 상황을 어떻게 넘기셨어요?']},
      {q:'그런 일이 가장 심했던 한 번은 언제였나요?',why:'문제의 강도와 빈도 가늠',p:['그때 무엇을 하셨어요?','예를 들면요?'],only60:true}]},
    {name:'대안과 전환 비용',how:'의사결정 재구성',qs:[
      {q:'같은 일을 다른 방법으로 해 보신 적이 있다면 그 경험을 이야기해 주세요.',why:'대체재와 전환 비용',p:['그 방법은 어떤 점 때문에 그만두셨어요?','지금 방식을 계속 쓰는 데는 무엇이 작용하나요?']},
      {q:'지금 쓰시는 방법이 갑자기 없어진다면 가장 먼저 무엇을 하실 것 같으세요?',why:'의존도 확인 (미래 의향은 낮은 신뢰도로 기록)',p:['그 방법은 어디서 알게 되셨어요?','조금 더 자세히요?']}]},
    {name:'반증 찾기',how:'반대 사례 탐색',qs:[
      {q:'지금 방식이 아무 문제 없이 잘 맞았던 때를 하나 이야기해 주세요.',why:'확증 편향을 막기 위해 가설과 반대되는 사례를 의도적으로 찾기',p:['그때는 무엇이 달랐어요?','그런 경우는 얼마나 자주 있나요? 가장 최근은요?']}]}
  ];
  const src=c.kind==='exp'?E:V;
  const mins=blockMins(c);
  return mins.map((m,i)=>({...src[i],min:m,rq:(i%rqs.length)+1,qs:src[i].qs.filter(q=>c.dur===60||!q.only60)}));
}

function checklist(c){
  const pre=['RQ 2~3개로 압축하고 가설(H1, H2…)과 연결','스크리너로 대상 확보, 세그먼트별 4~6명 + 노쇼 대비 20%','동의서, 녹음 도구, 백업 녹음 준비','동료 1명 + 실제 사용자 1명과 파일럿 후 가이드 v1.1로 수정'];
  const dur=['발화 비율 진행자 2 : 참가자 8 유지','질문 뒤 5~10초 침묵 견디기, 보기 제시 금지','모든 답변에 최소 2단계 꼬리 질문','참가자가 쓴 단어 그대로 되돌려주기(미러링)','블록이 끝날 때마다 요약 확인','기록자는 발화·관찰·해석을 나눠 적기'];
  const post=['24시간 안에 디브리핑: 톱 인사이트 3개, 인용구 5~7개, 고칠 점','전사 → 이름·연락처 마스킹, 참가자는 P01 코드로','1차 코딩에 신뢰도 표시, 0.7 미만은 사람이 확정','새 정보가 더 나오지 않는지(포화) 보고 추가 세션 결정'];
  if(c.mode==='on'){pre.push('세션 2분 전 오디오·화면 공유 리허설');dur.splice(1,0,'카메라를 보며 시선 맞추기');post.splice(1,0,'녹화 파일을 클라우드와 로컬에 이중 백업했는지 확인')}
  else{pre.push('조용한 장소와 녹음기 배터리 확인, 시연용 기기 지참을 미리 안내');dur.splice(1,0,'진행자와 기록자 자리를 참가자 시야에서 분리')}
  if(c.kind==='val')dur.push('가설과 어긋나는 반증 사례를 의도적으로 듣기');
  return[['사전',pre],['진행 중',dur],['사후',post]];
}

function consent(c){
  const rec=c.mode==='on'?'화면과 음성을 녹화':'음성을 녹음';
  const lines=[
    `오늘 이야기는 ${c.topic}을(를) 더 잘 이해하기 위한 리서치예요. 무언가를 평가하거나 판매하려는 자리가 아니니, 정답이나 오답은 없어요.`,
    `정확하게 기록하려고 대화 내용을 ${rec}하고 싶은데 괜찮으실까요? 녹음본은 분석에만 쓰고 외부에 공개하지 않아요.`,
    `이름과 연락처 같은 개인정보는 P01 같은 익명 코드로 바꿔서 정리하고, 정해진 보관 기간이 지나면 파기해요.`,
    `답하고 싶지 않은 질문은 넘기셔도 되고, 언제든 인터뷰를 멈추실 수 있어요. 나중에라도 “이 얘기는 빼 주세요” 하시면 그 부분은 분석에서 빼요.`,
    `오늘은 약 ${c.dur}분 진행하고, 마치면 안내드린 리워드를 드려요. 궁금한 점이 있으면 지금 편하게 물어봐 주세요.`
  ];
  if(c.mode==='on')lines.push('화면이 멈추거나 소리가 끊기면 바로 말씀해 주세요. 제가 잠시 조용한 건 생각하실 시간을 드리는 거예요.');
  lines.push('동의해 주시면 지금부터 녹음을 시작할게요. 녹음 중이라는 걸 한 번 더 말씀드리고, 동의하신다는 대답을 녹음으로 남겨 주세요.');
  return lines;
}

// ---- 가이드 문서: 화면에 보이는 내용을 모두 담은 값. 고치기·복사·저장은 모두 이 값을 쓴다 ----
function build(c,ai){
  const sug=!c.rqs.length;
  const rqs=sug?(ai?ai.rqs:suggestRQ(c)):c.rqs;
  const warm=ai?ai.warm:['요즘 하루를 어떻게 보내시는지 간단히 소개해 주세요.',`‘${c.topic}’는 평소 생활에서 어느 정도 자리를 차지하나요?`];
  const close=ai?ai.close:['오늘 이야기 중에 꼭 덧붙이고 싶은 게 있으세요?','제가 여쭤봤어야 했는데 묻지 않은 게 있을까요?'];
  return{
    input:{topic:c.topic,bg:c.bg,target:c.target,kind:c.kind,dur:c.dur,mode:c.mode},
    ai:ai?MODEL:'',sug,rqs:[...rqs],
    warm:warm.map(q=>({q,why:'말문 열기와 답변 스타일 파악',p:['예를 들면요?','그다음엔요?']})),
    blocks:ai?ai.blocks:blocks(c,rqs),
    close:close.map(q=>({q,why:'놓친 주제 회수',p:['조금 더 자세히요?','그 이야기는 어떤 점에서 떠오르셨어요?']})),
    consent:ai?ai.consent:consent(c)
  };
}

const tidy=s=>s.replace(/\s+/g,' ').trim();
// 고치는 동안 생긴 빈 줄과 공백을 정리한 사본
function cleaned(g){
  const qs=a=>a.map(x=>({q:tidy(x.q),why:x.why,p:x.p.map(tidy).filter(Boolean)}));
  return{...g,rqs:g.rqs.map(tidy),warm:qs(g.warm),close:qs(g.close),blocks:g.blocks.map(b=>({...b,qs:qs(b.qs)}))};
}

const kindText=g=>g.input.kind==='exp'?'탐색형':'검증형';
const modeText=g=>g.input.mode==='on'?'원격':'대면';

function plainText(g0){
  const g=cleaned(g0),c=g.input,fl=flow(c);
  let n=0;const pq=q=>{n++;return`Q${n}. ${q.q}\n${q.p.map(x=>`   ↳ ${x}`).join('\n')}`};
  return[`# 인터뷰 가이드: ${c.topic}`,`${kindText(g)} · ${c.dur}분 · ${modeText(g)} · 1:1 반구조화 · v1.0 초안`,`대상: ${c.target}`,c.bg?`배경: ${c.bg}`:'',
    `\n## 연구 질문${g.sug?' (AI 제안)':''}`,...g.rqs.map((r,i)=>`RQ${i+1}. ${r}`),
    `\n## 세션 흐름`,...fl.map(r=>`${String(r.start).padStart(2,'0')}:00  ${r.name} ${r.min}분  ${r.memo}`),
    `\n## 질문`,`### 워밍업 (${fl[2].min}분)`,...g.warm.map(pq),
    ...g.blocks.flatMap(b=>[`### ${b.name} (RQ${b.rq} · ${b.how} · ${b.min}분)`,...b.qs.map(pq),'   블록 정리: 정리하면 ~라는 말씀이 맞을까요?']),
    `### 클로징 (${fl[4].min}분)`,...g.close.map(pq),
    `\n## 진행자 체크리스트`,...checklist(c).flatMap(([h,it])=>[`### ${h}`,...it.map(x=>`- [ ] ${x}`)]),
    `\n## 동의·녹음 안내`,g.consent.join('\n')].filter(s=>s!=='').join('\n');
}

// note: 생성 직후 한 번만 보여줄 안내(HTML)
function render(note=''){
  const g=S.guide,c=g.input;
  const fl=flow(c),ck=checklist(c),rqs=g.rqs,bl=g.blocks;
  let qn=0;
  // data-edit은 S.guide 안의 위치. 누르면 그 자리에서 고친다.
  const ed=(path,text,label)=>`contenteditable="plaintext-only" role="textbox" aria-label="${label}" spellcheck="false" data-edit="${path}">${esc(text)}`;
  const qHTML=(q,path)=>{qn++;return`<div class="q"><span class="no">Q${qn}</span><div><p ${ed(path+'.q',q.q,`질문 ${qn}`)}</p><div class="why">${esc(q.why)}</div><ul>${q.p.map((x,i)=>x.trim()?`<li><span ${ed(`${path}.p.${i}`,x,`질문 ${qn}의 꼬리 질문`)}</span></li>`:'').join('')}</ul></div></div>`};
  const bar=fl.map(r=>`<div class="${r.key?'k':''}" style="flex:${r.min} 1 0" title="${esc(r.name)} ${r.min}분"><b>${r.min}분</b><small>${esc(r.name)}</small></div>`).join('');
  $('out').innerHTML=`<article class="doc">
  <div class="dochead">
    <div><h2>${esc(c.topic)}</h2>
    <div class="tags"><span class="tag">${kindText(g)}</span><span class="tag">${c.dur}분</span><span class="tag">${modeText(g)}</span><span class="tag">1:1 반구조화</span><span class="tag">가이드 v1.0 초안</span>${g.ai?`<span class="tag">AI 생성 · ${esc(g.ai)}</span>`:''}</div></div>
    <div class="docbtns"><button type="button" class="btn" id="copyAll">전체 복사</button><button type="button" class="btn pri" id="saveBtn">마이페이지에 저장</button></div>
  </div>
  <p class="state" id="state" role="status"></p>
  ${note}
  <nav class="toc" aria-label="가이드 목차"><a href="#s-rq">연구 질문</a><a href="#s-flow">세션 흐름</a><a href="#s-q">질문</a><a href="#s-chk">체크리스트</a><a href="#s-con">동의·녹음 안내</a></nav>
  <section id="s-rq"><h3>이번 인터뷰로 답할 질문은 ${rqs.length}개예요${g.sug?'<span class="ai">AI 제안</span>':''}</h3>
  <p class="lede">대상: ${esc(c.target)}${c.bg?`<br>배경: ${esc(c.bg)}`:''}</p>
  <ol class="rq">${rqs.map((r,i)=>`<li><b>RQ${i+1}</b><span ${ed('rqs.'+i,r,`연구 질문 ${i+1}`)}</span></li>`).join('')}</ol>
  ${rqs.length>3?'<div class="warn">연구 질문이 4개 이상이에요. 다 물어보려 하면 깊이가 얕아져요. 2~3개로 줄여 보세요.</div>':''}
  ${g.sug?'<div class="warn">비워 두셔서 제안한 연구 질문이에요. 팀의 가설과 맞는지 확인하고 고쳐 쓰세요.</div>':''}
  </section>
  <section id="s-flow"><h3>${c.dur}분 중 ${fl[3].min}분을 본 질문에 써요</h3>
  <p class="lede">넓고 편한 질문에서 시작해 구체적 경험, 깊은 질문으로 좁혀 가요.</p>
  <div class="bar" aria-hidden="true">${bar}</div><div class="axis"><span>0분</span><span>${c.dur}분</span></div>
  ${c.mode==='on'?'<div class="warn">세션 시작 2분 전에 오디오와 화면 공유를 먼저 점검하세요. 이 시간은 세션 밖이에요.</div>':''}
  <div class="scroll"><table class="stack"><thead><tr><th>구간</th><th>시작</th><th>시간</th><th>진행 메모</th></tr></thead><tbody>
  ${fl.map(r=>`<tr class="${r.key?'k':''}"><td><b>${esc(r.name)}</b></td><td class="n">${String(r.start).padStart(2,'0')}:00</td><td class="n">${r.min}분</td><td>${esc(r.memo)}${r.key?`<br><span style="color:var(--sub)">${bl.map(b=>`${esc(b.name)} ${+b.min}분`).join(' · ')}</span>`:''}</td></tr>`).join('')}
  </tbody></table></div></section>
  <section id="s-q"><h3>${bl.length}개 주제 블록, 블록마다 2단계 이상 꼬리 질문</h3>
  <p class="lede">질문지는 지도예요. 그대로 읽지 말고 대화 흐름을 따라가세요. ↳는 꼬리 질문이에요.<br>질문을 누르면 바로 고칠 수 있어요. 꼬리 질문은 내용을 모두 지우면 빠져요.</p>
  <div class="blk"><div class="blkh"><h4>워밍업</h4><span>넓고 편한 질문</span><span class="min">${fl[2].min}분</span></div>
  ${g.warm.map((q,i)=>qHTML(q,`warm.${i}`)).join('')}</div>
  ${bl.map((b,j)=>`<div class="blk"><div class="blkh"><h4>${esc(b.name)}</h4><span>RQ${+b.rq} · ${esc(b.how)}</span><span class="min">${+b.min}분</span></div>
  ${b.qs.map((q,i)=>qHTML(q,`blocks.${j}.qs.${i}`)).join('')}<div class="sum">블록 정리: “정리하면 ~라는 말씀이 맞을까요?”</div></div>`).join('')}
  <div class="blk"><div class="blkh"><h4>클로징</h4><span>빠진 것 확인과 감사</span><span class="min">${fl[4].min}분</span></div>
  ${g.close.map((q,i)=>qHTML(q,`close.${i}`)).join('')}</div>
  <div class="warn">피해야 할 질문: 예/아니요로 끝나는 질문, “불편하셨죠?” 같은 유도, 한 문장에 두 가지 묻기, “왜요?”라고 바로 묻기(“어떤 점 때문에…”로 바꾸기), “이런 기능 어때요?” 같은 피칭.</div>
  </section>
  <section id="s-chk"><h3>진행자 체크리스트</h3>
  <p class="lede">체크한 항목은 이 화면에서만 표시되고 저장되지 않아요.</p>
  <div class="cols">${ck.map(([h,items],k)=>`<div><h4>${h}</h4>${items.map((x,i)=>`<label class="chk"><input type="checkbox" id="c${k}-${i}"><span>${esc(x)}</span></label>`).join('')}</div>`).join('')}</div>
  <div class="prog" id="prog"></div></section>
  <section id="s-con" style="border-bottom:0"><h3>녹음 전에 이 안내를 읽고 동의를 받아요</h3>
  <p class="lede">세션 시작 전에 서면 동의서를 먼저 받고, 녹음을 켜기 직전 아래 문구로 한 번 더 확인해요.</p>
  <div class="sh"><h4>말로 하는 안내 (약 ${fl[1].min}분)</h4><button type="button" class="btn" id="copyCon">안내 문구 복사</button></div>
  <div class="script">${g.consent.map(l=>`<p>${esc(l)}</p>`).join('')}</div>
  <div class="sh"><h4>서면 동의서에 들어갈 5가지</h4></div>
  <ol class="form5"><li><b>목적</b>: ${esc(c.topic)} 이해를 위한 리서치이며 평가·판매 목적이 아님</li><li><b>녹음·녹화</b>: 분석에만 사용, 외부 비공개 (□ 동의 □ 미동의)</li><li><b>데이터 처리</b>: 개인정보는 익명 코드(P01…)로 바꾸고 보관 기간이 지나면 파기</li><li><b>권리</b>: 답변 거부와 중단 가능, 철회하면 데이터 즉시 삭제</li><li><b>리워드</b>: 세션을 마치면 지급할 리워드 내용</li></ol>
  <p class="note">고령자, 미성년자, 환자처럼 보호가 필요한 참가자는 보호자 동의와 휴식 시간을 더해 주세요.</p>
  </section></article>`;
  prog();showState();
}
const scrollToDoc=()=>$('out').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});

// ---- 작업 중인 가이드. 로그인하러 다녀오거나 새로고침해도 남도록 이 탭에만 보관한다 ----
const DRAFT='uxa.guide.draft';
// id·title: 마이페이지에 저장된 원본, dirty: 저장하지 않은 내용 있음, edited: 손으로 고친 내용 있음, pending: 로그인 후 이어서 저장할 제목
let S={guide:null,id:'',title:'',dirty:false,edited:false,pending:''};
function keep(){try{if(S.guide&&S.dirty)sessionStorage.setItem(DRAFT,JSON.stringify(S));else sessionStorage.removeItem(DRAFT);return true}catch(e){return false}}
function readDraft(){try{const d=JSON.parse(sessionStorage.getItem(DRAFT)||'null');return d?.guide?d:null}catch(e){return null}}
function showState(){
  $('state').textContent=S.id?(S.dirty?`‘${S.title}’에 저장하지 않은 수정이 있어요.`:`‘${S.title}’(으)로 저장되어 있어요.`):'아직 저장하지 않은 가이드예요.';
}
function showUrl(){history.replaceState(null,'',S.id?'?id='+S.id:location.pathname)}
function fillForm(g){
  $('topic').value=g.input.topic;$('bg').value=g.input.bg;$('target').value=g.input.target;$('rqs').value=g.rqs.join('\n');
  setRadio('kind',g.input.kind);setRadio('dur',g.input.dur);setRadio('mode',g.input.mode);
}

function setAt(path,value){const keys=path.split('.'),last=keys.pop();keys.reduce((o,k)=>o[k],S.guide)[last]=value}
let before='';
$('out').addEventListener('focusin',e=>{if(e.target.dataset.edit)before=e.target.textContent});
$('out').addEventListener('input',e=>{
  const path=e.target.dataset.edit;if(!path)return;
  setAt(path,e.target.textContent);S.dirty=S.edited=true;keep();showState();
});
$('out').addEventListener('keydown',e=>{if(e.target.dataset.edit&&e.key==='Enter'&&!e.isComposing){e.preventDefault();e.target.blur()}});
$('out').addEventListener('focusout',e=>{
  const path=e.target.dataset.edit;if(!path||e.target.textContent.trim())return;
  if(/\.p\.\d+$/.test(path)){e.target.closest('li').remove();return}
  e.target.textContent=before;setAt(path,before);keep();toast('질문은 비워 둘 수 없어 되돌렸어요');
});

// ---- 마이페이지에 저장 ----
const dlg=$('saveDlg'),dlgErr=$('saveErr');
async function loggedIn(){try{await api('GET','/me');return true}catch(e){if(e.status===401)return false;throw e}}
function showDialog(isMember,error=''){
  if(!dlg.open){$('saveTitle').value=S.pending||S.title||[...S.guide.input.topic].slice(0,100).join('')}
  $('saveLead').textContent=!isMember?'저장하려면 로그인이 필요해요. 지금 만든 가이드는 그대로 두고, 로그인하면 이어서 저장해요.':S.id?'원본에 덮어쓰거나, 원본은 두고 새 가이드로 저장할 수 있어요.':'마이페이지의 ‘내 인터뷰 가이드’에 저장해요.';
  $('memberBtns').hidden=!isMember;$('guestBtns').hidden=isMember;
  $('overwrite').hidden=!S.id;$('saveNew').textContent=S.id?'새로 저장':'저장';$('saveNew').classList.toggle('pri',!S.id);
  dlgErr.textContent=error;dlgErr.hidden=!error;
  if(!dlg.open){dlg.showModal();$('saveTitle').select()}
}
function titleOrError(){
  const t=tidy($('saveTitle').value),n=[...t].length;
  if(n>=1&&n<=100)return t;
  dlgErr.textContent=n?'제목은 100자까지 쓸 수 있어요.':'제목을 입력해 주세요.';dlgErr.hidden=false;$('saveTitle').focus();return'';
}
let saving=false;
async function store(title,overwrite){
  if(saving)return;saving=true;
  const buttons=dlg.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  try{
    const body={title,guide:cleaned(S.guide)};
    const {guide}=overwrite?await api('PATCH','/guides/'+S.id,body):await api('POST','/guides',body);
    Object.assign(S,{id:guide.id,title:guide.title,dirty:false,edited:false,pending:''});
    keep();showUrl();showState();if(dlg.open)dlg.close();
    toast(overwrite?'덮어썼어요':'마이페이지에 저장했어요');
  }catch(e){
    S.pending=title;
    if(e.code==='NO_GUIDE'){S.id='';showUrl();showState();showDialog(true,'저장된 원본을 찾을 수 없어요. 새 가이드로 저장해 주세요.')}
    else if(e.status===401)showDialog(false);
    else showDialog(true,e.message);
    S.pending='';
  }finally{saving=false;buttons.forEach(b=>b.disabled=false)}
}
async function openSave(){
  const b=$('saveBtn');b.disabled=true;
  try{showDialog(await loggedIn())}catch(e){toast(e.message)}
  b.disabled=false;
}
// 제목과 가이드를 탭에 남겨 두고 로그인·가입 화면으로 간다. 돌아오면 start()가 이어서 저장한다.
function leaveToLogin(page){
  const t=titleOrError();if(!t)return;
  S.pending=t;S.dirty=true;
  if(!keep()){dlgErr.textContent='이 브라우저가 임시 보관을 막고 있어요. 전체 복사로 내용을 남긴 뒤 로그인해 주세요.';dlgErr.hidden=false;return}
  location.href=page+'?next=guide'+(S.id?'&id='+S.id:'');
}
$('saveForm').addEventListener('submit',e=>{
  e.preventDefault();
  // Enter로 보내면 숨은 버튼이 잡힐 수 있어, 지금 보이는 버튼 기준으로 정한다
  const guest=$('memberBtns').hidden,action=e.submitter?.value;
  if(guest)return leaveToLogin(action==='signup'?'signup.html':'login.html');
  const t=titleOrError();if(t)store(t,!!S.id&&action==='overwrite');
});
$('saveCancel').addEventListener('click',()=>dlg.close());
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});

// ---- 화면을 열 때: 저장한 가이드 불러오기, 작업 중이던 가이드 되살리기 ----
async function start(){
  const id=new URLSearchParams(location.search).get('id')||'';
  const draft=readDraft();
  if(id&&draft?.id!==id&&(!draft||await ask(`저장하지 않은 가이드 ‘${draft.title||draft.guide.input.topic}’가 있어요. 버리고 다른 가이드를 열까요?`,'버리고 열기'))){
    try{
      const {guide}=await api('GET','/guides/'+encodeURIComponent(id));
      S={guide:guide.content,id:guide.id,title:guide.title,dirty:false,edited:false,pending:''};
      keep();fillForm(S.guide);render();scrollToDoc();
    }catch(e){
      if(e.status===401){location.replace('login.html?next=guide&id='+encodeURIComponent(id));return}
      const none=e.status===404;
      $('out').innerHTML=`<div class="empty"><h2>가이드를 열지 못했어요</h2><p>${none?'삭제했거나 내 가이드가 아니에요.':esc(e.message)}</p><p><a class="btn" href="mypage.html">마이페이지로 가기</a></p></div>`;
    }
    return;
  }
  if(!draft)return;
  S={...S,...draft};
  const title=S.pending;S.pending='';keep();
  fillForm(S.guide);render();showUrl();scrollToDoc();
  if(!title)return;
  try{
    if(!await loggedIn())return;
    S.pending=title;
    if(S.id)showDialog(true);else await store(title,false);
    S.pending='';
  }catch(e){toast(e.message)}
}

function prog(){const all=document.querySelectorAll('.chk input');if(!all.length)return;const d=[...all].filter(x=>x.checked).length;$('prog').textContent=`${all.length}개 중 ${d}개 완료`}
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2400)}
async function copy(s,m){try{await navigator.clipboard.writeText(s);toast(m)}catch(e){toast('복사하지 못했어요. 직접 선택해서 복사해 주세요.')}}

// ---- AI 연결: UXA API 서버(Cloudflare Worker) 경유. 키는 서버 비밀값에만 있음 ----
const MODEL='gpt-6-luna';
const API='https://uxa-api.ai-xr-lab.workers.dev';
let aiReady=false;
function setConn(ok,label){
  aiReady=ok;$('stat').textContent=label;
  $('dot').classList.toggle('on',ok);$('connT').textContent=ok?`AI 연결 · ${MODEL}`:'예시 모드';
  $('modeNote').textContent=ok?`${MODEL}이(가) 입력에 맞춰 가이드를 써요. 빈 칸은 흐린 예시 문구로 채워요.`:'AI 서버에 연결되지 않아 예시 가이드를 만들어요. 빈 칸은 흐린 예시 문구로 채워요.';
}
async function checkHealth(){
  try{
    const r=await fetch(API+'/health');const d=await r.json();
    setConn(d.openai==='연결됨',d.openai==='연결됨'?'연결됨':(d.openai||'확인 필요'));
  }catch(e){setConn(false,'서버에 닿지 못함')}
  return aiReady;
}
function showRes(cls,msg){const r=$('res');r.className='res '+cls;r.textContent=msg}
function errText(e){
  if(e.status===403)return'AI 서버가 아직 이 주소의 요청을 허용하지 않아요. uxa-api Worker의 ALLOWED_ORIGINS를 확인해 주세요.';
  if(e.status===401)return'서버에 있는 OpenAI 키가 맞지 않거나 폐기됐어요. Cloudflare의 OPENAI_API_KEY를 확인해 주세요.';
  if(e.status===429)return'크레딧이 부족하거나 요청 한도를 넘었어요. OpenAI 결제 화면에서 잔액을 확인해 주세요.';
  if(e.status)return`서버 오류 ${e.status}: ${e.message||'알 수 없는 오류'}`;
  return'AI 서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.';
}
async function callOpenAI(instructions,inputText,effort,json){
  const body={model:MODEL,instructions,input:inputText,reasoning:{effort}};
  if(json)body.text={format:{type:'json_object'}};
  let r;
  try{r=await fetch(API+'/v1/responses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
  catch(e){throw Object.assign(new Error('network'),{status:0})}
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error(String(d.error?.message||'').slice(0,200)),{status:r.status});
  const txt=(d.output||[]).flatMap(o=>o.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('').trim();
  return{txt,model:d.model||MODEL,usage:d.usage||{}};
}

const RULES=`너는 UX 리서치 진행자를 돕는 사용자 인터뷰 가이드 설계자다. 1:1 반구조화 인터뷰 가이드를 한국어 존댓말 구어체로 쓴다.
규칙:
- 메인 질문은 개방형("~에 대해 이야기해 주세요"). 예/아니요로 끝나는 질문 금지.
- 일반론("보통 ~하세요?") 대신 가장 최근의 구체적 사건 하나를 떠올리게 한다.
- 유도 금지("불편하셨죠?" 대신 "어떠셨나요?"). 한 문장에 한 가지만 묻는다.
- "왜요?"를 직접 묻지 않고 "어떤 점 때문에 ~하셨어요?"로 묻는다.
- 솔루션 피칭("이런 기능 어때요?")과 미래 가정 질문을 피하고 문제와 행동을 묻는다.
- 꼬리 질문은 메인 질문마다 2~3개, 짧게("예를 들면요?", "그다음엔요?", "그때 어떤 기분이었어요?" 같은 형식).
- 블록마다 기법 하나: 인지적 재연, 결정적 사건 기법, 래더링, 의사결정 재구성, 반증 탐색 중에서 고른다.
- 퍼널 순서: 넓은 구체 경험 → 곤란·극단 경험 → 가치·동기(래더링) 순으로 깊어진다.
- 탐색형은 문제 공간을 넓게 찾고, 검증형은 가설을 행동 증거로 확인하며 반드시 반증 사례를 찾는 블록을 넣는다.
- 원격이면 화면 공유를, 대면이면 실물이나 기기 시연을 요청하는 꼬리 질문을 활용한다.
JSON 객체 하나만 출력한다.`;

async function aiGuide(c){
  const mins=blockMins(c);
  const brief={연구주제:c.topic,배경:c.bg,연구질문:c.rqs,인터뷰대상:c.target,인터뷰성격:c.kind==='exp'?'탐색형':'검증형',세션시간:c.dur+'분',진행방식:c.mode==='on'?'원격(화상)':'대면',주제블록수:mins.length,블록별시간분:mins};
  const schema=`다음 입력으로 인터뷰 가이드를 JSON으로 써라.
입력: ${JSON.stringify(brief)}
출력 형식:
{"rqs":["연구 질문 2~3개. 입력에 연구질문이 있으면 그대로 돌려준다"],
"warm":["워밍업 질문 2개"],
"blocks":[{"name":"블록 이름(10자 안팎)","how":"기법","rq":1,"qs":[{"q":"메인 질문","why":"질문 목적(20자 안팎)","p":["꼬리 질문","꼬리 질문"]}]}],
"close":["클로징 질문 2개"],
"consent":["녹음 직전에 읽는 구어체 안내 문장 5~7개: 목적(평가·판매 아님), ${c.mode==='on'?'화면·음성 녹화':'음성 녹음'} 동의, 익명 코드(P01)와 보관 기간 후 파기, 답변 거부·중단·철회 권리, 약 ${c.dur}분과 리워드, 녹음 시작 확인"]}
blocks는 정확히 ${mins.length}개, 블록 시간은 차례로 ${mins.join(', ')}분이며 시간에 맞게 블록당 메인 질문 1~3개. rq는 해당 블록이 답하는 연구 질문 번호.`;
  const {txt}=await callOpenAI(RULES,schema,'low',true);
  let d;try{d=JSON.parse(txt)}catch(e){throw new Error('AI 응답을 읽지 못했어요.')}
  const S=x=>String(x??'').trim();
  const list=(a,n)=>Array.isArray(a)?a.map(S).filter(Boolean).slice(0,n):[];
  const rqs=list(d.rqs,3);
  const raw=(Array.isArray(d.blocks)?d.blocks:[]).slice(0,mins.length);
  if(raw.length<2)throw new Error('AI가 질문 블록을 충분히 만들지 못했어요.');
  const total=mins.reduce((a,b)=>a+b,0),even=Math.floor(total/raw.length);
  const blocksOut=raw.map((b,i)=>({name:S(b.name)||`블록 ${i+1}`,how:S(b.how)||'반구조화',min:raw.length===mins.length?mins[i]:(i===raw.length-1?total-even*(raw.length-1):even),
    rq:Math.min(Math.max(parseInt(b.rq)||1,1),Math.max(rqs.length,1)),
    qs:(Array.isArray(b.qs)?b.qs:[]).map(q=>({q:S(q.q),why:S(q.why),p:list(q.p,4)})).filter(q=>q.q)})).filter(b=>b.qs.length);
  if(blocksOut.length<2)throw new Error('AI가 질문을 충분히 만들지 못했어요.');
  const warm=list(d.warm,3),close=list(d.close,3),cons=list(d.consent,8);
  return{rqs:rqs.length?rqs:suggestRQ(c),blocks:blocksOut,
    warm:warm.length?warm:['요즘 하루를 어떻게 보내시는지 간단히 소개해 주세요.'],
    close:close.length?close:['오늘 이야기 중에 꼭 덧붙이고 싶은 게 있으세요?'],
    consent:cons.length?cons:consent(c)};
}

$('openSet').addEventListener('click',()=>{$('res').className='res';$('set').showModal()});
$('closeSet').addEventListener('click',()=>$('set').close());
$('set').addEventListener('click',e=>{if(e.target===$('set'))$('set').close()});
$('testKey').addEventListener('click',async()=>{
  const b=$('testKey');b.disabled=true;showRes('wait','서버를 거쳐 OpenAI에 물어보는 중…');const t0=performance.now();
  try{
    if(!await checkHealth())throw Object.assign(new Error($('stat').textContent),{status:$('stat').textContent==='서버에 닿지 못함'?0:500});
    const r=await callOpenAI('너는 연결 확인용 도우미다.','연결 테스트예요. 한국어로 15자 이내의 짧은 인사 한 문장만 답해 주세요.','none',false);
    const s=((performance.now()-t0)/1000).toFixed(1);
    showRes('ok',`연결 성공 · ${r.model} · ${s}초 · 토큰 ${r.usage.total_tokens??'-'}개\n응답: ${r.txt||'(빈 응답)'}`);
  }catch(e){showRes('bad','연결 실패 · '+errText(e))}
  b.disabled=false;
});

$('f').addEventListener('submit',async e=>{
  e.preventDefault();save();
  if(S.edited&&!await ask('저장하지 않은 수정이 있어요. 새로 생성하면 사라져요.','새로 생성'))return;
  const c=input(),go=document.querySelector('.go');
  const show=(ai,err)=>{
    S={guide:build(c,ai),id:'',title:'',dirty:true,edited:false,pending:''};keep();showUrl();
    render(`<p class="note">${ai?`${c.example?'흐린 예시 문구를 바탕으로 ':''}AI가 입력에 맞춰 쓴 초안이에요. 유도·이중 질문이 없는지 검수하고, 파일럿 후 v1.1로 고쳐 쓰세요.`:`${c.example?'흐린 예시 문구로 만든 ':''}예시 가이드예요. AI 서버에 연결되면 입력에 맞춰 질문을 새로 써요. 파일럿 후 v1.1로 고쳐 쓰세요.`}</p>
    ${err?`<div class="warn">AI 생성에 실패해 예시 가이드를 보여 드려요. ${esc(err)}</div>`:''}`);
    scrollToDoc();
  };
  go.disabled=true;
  try{
    if(!aiReady&&!await checkHealth()){show(null);return}
    go.textContent='AI가 가이드를 쓰는 중…';
    show(await aiGuide(c));
  }catch(err){show(null,err.status!==undefined?errText(err):err.message)}
  finally{go.disabled=false;go.textContent='가이드 생성'}
});
$('modelT').textContent=MODEL;$('srv').textContent=API.replace('https://','');
checkHealth();
$('f').addEventListener('input',save);$('f').addEventListener('change',save);
$('reset').addEventListener('click',()=>{ids.forEach(i=>$(i).value='');save();$(ids[0]).focus()});
$('out').addEventListener('change',e=>{if(e.target.matches('.chk input'))prog()});
$('out').addEventListener('click',e=>{
  if(e.target.id==='copyAll')copy(plainText(S.guide),'가이드 전체를 복사했어요');
  if(e.target.id==='copyCon')copy(S.guide.consent.join('\n'),'안내 문구를 복사했어요');
  if(e.target.id==='saveBtn')openSave();
});
load();
start();
