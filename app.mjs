import {emptyState,filterRecords,normalizeAnswer,recordAnswer,summary,makeQueue,validateState,localDay} from './core.mjs';

const $=(s,root=document)=>root.querySelector(s);
const main=$('#main');
let dataset,records,byId,state,key,saveWarning='',offlineReady=false,registration=null,installPrompt=null,storageConflict=false;
let page='home',lastPage='',dir={query:'',row:'',ending:'',page:0},config={mode:'test',row:'',ending:'',limit:10,onlyErrors:false};
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>Number(x).toLocaleString('ru-RU');
const btn=(label,action,style='')=>`<button class="btn ${style}" data-action="${action}" type="button">${label}</button>`;
const stat=(value,label)=>`<div class="metric"><strong>${value}</strong><span>${label}</span></div>`;
function toast(msg){$('#toast').textContent=msg;$('#toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').hidden=true,4200);}
function warn(msg){saveWarning=msg;$('#warning').textContent=msg;$('#warning').hidden=!msg;}
function save(){if(storageConflict)return;try{localStorage.setItem(key,JSON.stringify(state));}catch{warn('Не удалось сохранить прогресс. Сейчас он хранится только до закрытия страницы. Скачайте резервную копию в разделе «Прогресс».');}}
function load(){
  try{const raw=localStorage.getItem(key);if(raw)return validateState(JSON.parse(raw),records,dataset.datasetId);}
  catch{warn('Сохранённый прогресс недоступен или повреждён. Начата новая история; исходная копия не перезаписывается до следующего ответа. Можно восстановить резервную копию в разделе «Прогресс».');}
  return {...emptyState(),datasetId:dataset.datasetId};
}
const options=(values,current,all)=>`<option value="">${all}</option>`+values.map(v=>`<option ${v===current?'selected':''} value="${v}">${v}</option>`).join('');
function rowOptions(current){return options([...new Set(records.map(r=>r.row))],current,'Все ряды');}
function endingOptions(current){return options([...new Set(records.map(r=>r.ending))],current,'Все окончания');}
function progressRows(){return [...new Set(records.map(r=>r.row))].map(row=>{const rr=records.filter(r=>r.row===row),ss=summary(state,rr);return `<div class="row-line"><span>Ряд ${row}</span><progress value="${ss.mastered}" max="${rr.length}" aria-label="Выучено в ряду ${row}"></progress><small>${ss.mastered} / ${rr.length}</small></div>`;}).join('');}
function heading(kicker,title,text=''){return `<p class="eyebrow">${kicker}</p><h1>${title}</h1>${text?`<p class="lead">${text}</p>`:''}`;}
function home(){
  const s=summary(state,records),sample=records.find(r=>r.id==='03-005-11')||records[0];
  const active=state.session&&state.session.index<state.session.ids.length;
  return `<section class="hero"><div><p class="eyebrow">ВАШ СКЛАД · ВАШ ТЕМП</p><h1>Знакомая ячейка.<br>Ответ без паузы.</h1><p class="lead">Небольшие тренировки, чтобы PBV вспоминался быстрее.</p><div class="actions">${btn(active?'Продолжить тренировку':'Начать тренировку',active?'resume':'open-train','lime')}</div></div><div class="hero-visual"><span class="mini-label">ЯЧЕЙКА ИЗ ВАШЕЙ ТАБЛИЦЫ</span><span class="sample-address">${sample.id}</span><div class="sample-answer"><span class="pill">Код PBV</span><strong>${sample.pbv}</strong></div></div></section>
  <div class="metric-grid">${stat(fmt(s.mastered),'выучено из '+fmt(records.length))}${stat(s.seen,'уже встречалось')}${stat(s.errors,'в повторении ошибок')}${stat(s.due,'пора повторить')}</div>
  <div class="section-head"><h2>Как будем учить?</h2><a class="text-link" href="#directory">Все ${fmt(records.length)} ячейки</a></div>
  <div class="two-col"><a class="mode-tile" href="#train" data-mode="cards"><span class="tile-icon" aria-hidden="true">▣</span><h3>Карточки</h3><p>Вспомните PBV, откройте ответ и оцените себя.</p><span class="text-link">Спокойно запомнить</span></a><a class="mode-tile" href="#train" data-mode="test"><span class="tile-icon" aria-hidden="true">⌨</span><h3>Тест</h3><p>Введите код в поле. Тренажёр проверит ответ.</p><span class="text-link">Проверить себя</span></a></div>
  <section class="panel row-progress"><div class="section-head"><h2>От ряда к ряду</h2><a class="text-link" href="#stats">Мой прогресс</a></div><p class="muted">Три верных ответа подряд — ячейка выучена.</p>${progressRows()}</section>
  ${s.errors?`<section class="panel"><h3>Дайте ошибкам ещё один шанс</h3><p class="muted">${s.errors} ячеек ждут повторения. Два верных ответа подряд убирают ячейку из списка ошибок.</p>${btn('Повторить ошибки','repeat')}</section>`:''}
  <a class="help-link" href="#help">Как установить и заниматься без интернета</a>`;
}
function directory(){
  return `${heading('СПРАВОЧНИК','Все ячейки под рукой','Ищите по адресу, его части или точному коду PBV. Нули в начале адреса сохранены из Excel.')}
  <div class="filters"><label class="field search">Поиск<input id="search" type="search" value="${esc(dir.query)}" placeholder="Например: 03-005 или 90" autocomplete="off"></label><label class="field">Ряд<select id="dir-row">${rowOptions(dir.row)}</select></label><label class="field">Окончание<select id="dir-ending">${endingOptions(dir.ending)}</select></label></div>
  <div id="directory-results"></div>`;
}
function drawDirectory(){
  const matches=filterRecords(records,dir),pages=Math.ceil(matches.length/50);dir.page=Math.max(0,Math.min(dir.page,pages-1));
  const view=matches.slice(dir.page*50,(dir.page+1)*50);
  $('#directory-results').innerHTML=`<div class="section-head"><p class="muted" role="status">Найдено: ${fmt(matches.length)} из ${fmt(records.length)}</p><button class="text-link" data-action="clear-filters" type="button">Сбросить фильтры</button></div><div class="directory-list"><div class="list-head"><span>Ячейка</span><span>PBV</span><span>Прогресс</span></div>${view.length?view.map(r=>{const p=state.progress[r.id];return `<div class="slot-row"><span class="slot-id">${r.id}</span><span class="pbv-tag">${r.pbv}</span><span class="slot-status ${p?.error?'error':''}">${p?.error?'Повторить':p?.streak>=3?'Выучена':p?'Изучается':'Новая'}</span></div>`;}).join(''):'<p class="empty">Ничего не найдено. Измените запрос или фильтры.</p>'}</div>${pages>1?`<div class="pagination"><button class="btn secondary" data-action="prev-page" ${dir.page===0?'disabled':''}>Назад</button><span>${dir.page+1} / ${pages}</span><button class="btn secondary" data-action="next-page" ${dir.page>=pages-1?'disabled':''}>Далее</button></div>`:''}`;
}
function train(){
  const s=state.session;
  if(s)return sessionView(s);
  const count=filterRecords(records,config).filter(r=>!config.onlyErrors||state.progress[r.id]?.error).length;
  return `<div class="narrow">${heading('ПРАКТИКА','Одна ячейка за раз','Начните с одного ряда и короткой серии. Ошибки и ячейки, которые пора повторить, идут первыми.')}
  <div class="tabs" role="group" aria-label="Режим тренировки"><button data-action="mode-cards" class="${config.mode==='cards'?'active':''}" aria-pressed="${config.mode==='cards'}">Карточки</button><button data-action="mode-test" class="${config.mode==='test'?'active':''}" aria-pressed="${config.mode==='test'}">Тест с вводом</button></div>
  <section class="panel"><div class="filters"><label class="field">Ряд<select id="train-row">${rowOptions(config.row)}</select></label><label class="field">Окончание<select id="train-ending">${endingOptions(config.ending)}</select></label><label class="field">Длина серии<select id="train-limit">${[10,20,50].map(n=>`<option value="${n}" ${config.limit===n?'selected':''}>${n} ячеек</option>`).join('')}</select></label></div><label class="check"><input type="checkbox" id="only-errors" ${config.onlyErrors?'checked':''}>Только мои ошибки</label><p class="muted">Подходит ячеек: <b>${count}</b>. В серии: ${Math.min(count,config.limit)}.</p><p class="muted">${config.mode==='test'?'Появится адрес ячейки. Введите её PBV — число от 1 до 99.':'Попробуйте вспомнить PBV до открытия ответа. Затем выберите «Помню» или «Не помню».'}</p><button class="btn" data-action="start" ${!count?'disabled':''}>Начать серию</button>${!count?'<p class="tip">Нет подходящих ячеек. Измените фильтры или отключите «Только мои ошибки».</p>':''}</section><a class="help-link" href="#help">Как работает повторение</a></div>`;
}
function sessionView(s){
  const done=s.index>=s.ids.length;
  if(done)return `<div class="narrow">${heading('СЕРИЯ ЗАВЕРШЕНА','Ещё немного увереннее.')}<section class="practice-card"><div class="result-mark" aria-hidden="true">✓</div><h2>${s.correct} из ${s.ids.length} ${s.mode==='test'?'верно':'вспомнили'}</h2><p class="muted">${s.wrong?'Ошибки сохранены. Вернитесь к ним в следующей серии.':'Отлично, продолжайте короткими сериями.'}</p><div class="actions">${btn('Новая серия','configure')}${btn('Повторить ошибки','repeat','secondary')}</div><a class="help-link" href="#stats">Посмотреть прогресс</a></section></div>`;
  const r=byId.get(s.ids[s.index]);
  return `<div class="narrow"><div class="practice-top"><span>${s.onlyErrors?'Повтор ошибок':s.mode==='test'?'Тест с вводом':'Карточки'}</span><span>${s.index+1} / ${s.ids.length}</span></div><progress value="${s.index}" max="${s.ids.length}" aria-label="Прогресс текущей серии"></progress><section class="practice-card"><p class="eyebrow">${s.mode==='test'?'Введите PBV этой ячейки':'Вспомните PBV этой ячейки'}</p><div class="address" id="current-address">${r.id}</div><span class="pill">Ряд ${r.row} · окончание ${r.ending}</span>
  ${s.answered?`<div class="feedback ${s.lastOk?'':'bad'}" role="status"><strong>${s.lastOk?(s.mode==='test'?'Верно!':'Отмечено: помню'):(s.mode==='test'?'Пока мимо. Запомним.':'Отмечено: не помню')}</strong><p>PBV: <b id="correct-answer">${r.pbv}</b>${!s.lastOk?' · добавлено в повторение':''}</p></div>${btn(s.index+1===s.ids.length?'Завершить серию':'Следующая ячейка','next','wide')}`:
  s.mode==='cards'?`<div class="answer-box">${s.revealed?`<span class="mini-label">Код PBV</span><div class="answer" id="correct-answer">${r.pbv}</div><div class="actions">${btn('Не помню','card-wrong','danger')}${btn('Помню','card-correct')}</div>`:`<p class="muted">Сначала ответьте себе, затем проверьте.</p>${btn('Показать PBV','reveal','wide')}`}</div>`:
  `<form id="answer-form" novalidate><label class="field" for="answer">Ваш ответ PBV<input id="answer" name="answer" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="—" autocomplete="off" enterkeyhint="done" aria-describedby="answer-error"></label><p id="answer-error" class="inline-error" role="status"></p><button class="btn" type="submit">Проверить ответ</button></form>`}</section><div class="practice-top"><span>Верно: ${s.correct} · Ошибок: ${s.wrong}</span><button class="text-link" data-action="configure" type="button">Другая серия</button></div><p class="tip">Прогресс сохраняется после каждого ответа. Можно уйти в справочник и вернуться.</p></div>`;
}
function stats(){
  const s=summary(state,records),today=state.days[localDay()]||{correct:0,wrong:0};
  const totals=Object.values(state.days).reduce((a,d)=>({total:a.total+d.testTotal,correct:a.correct+d.testCorrect}),{total:0,correct:0});
  const errors=records.filter(r=>state.progress[r.id]?.error);
  return `${heading('МОЙ ПРОГРЕСС','Память растёт с практикой.','Всё сохраняется в этом браузере на этом устройстве. Для переноса используйте резервную копию.')}
  <div class="metric-grid">${stat(s.mastered,'выучено из '+fmt(records.length))}${stat(totals.total?Math.round(totals.correct/totals.total*100)+'%':'—','точность в тестах')}${stat(today.correct+today.wrong,'ответов сегодня')}${stat(s.errors,'ячеек с ошибками')}</div>
  <div class="two-col"><section class="panel"><h2>Выучено по рядам</h2>${progressRows()}<p class="tip">Выучена = три верных ответа подряд. Карточки учитываются по вашей самооценке. Всего ответов: ${s.total}.</p></section><section class="panel"><h2>Повтор ошибок</h2><p class="muted">${s.errors?'Два верных ответа подряд снимают отметку ошибки. Ячейки с ошибками первыми попадут в обычную тренировку.':'Пока здесь пусто. Ошибочные ответы из карточек и теста появятся автоматически.'}</p>${errors.length?`<p class="slot-id">${errors.slice(0,4).map(r=>r.id).join(' · ')}${errors.length>4?' …':''}</p>${btn('Повторить ошибки','repeat')}`:''}</section></div>
  <section class="panel"><h2>Последние занятия</h2>${Object.keys(state.days).length?Object.keys(state.days).sort().reverse().slice(0,7).map(day=>{const d=state.days[day];return `<div class="history-row"><span>${new Date(day+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}</span><span>Верно ${d.correct} · Ошибок ${d.wrong}</span></div>`;}).join(''):'<p class="muted">Начните первую серию — здесь появится история.</p>'}</section>
  <section class="panel"><h2>Ваш прогресс — с вами</h2><p class="muted">Браузер может удалить данные при очистке или нехватке места. Сохраняйте копию время от времени. Восстановление заменяет текущий прогресс.</p><div class="storage-actions">${btn('Скачать копию','export')}${btn('Восстановить из файла','import','secondary')}${btn('Сбросить прогресс','reset','outline')}</div><input hidden type="file" id="import-file" accept="application/json,.json"><p class="tip">Перенос между телефоном, компьютером и установленным сайтом — через JSON-файл. Автоматической синхронизации нет.</p></section><a class="help-link" href="#help">Установка, офлайн и данные таблицы</a>`;
}
function help(){
  return `${heading('КАК ПОЛЬЗОВАТЬСЯ','Всегда под рукой.','Тренажёр работает как обычный сайт и может открываться отдельной иконкой на телефоне.')}
  <section class="panel"><h2>Установить на телефон</h2><ol class="help-list"><li>Откройте адрес сайта по HTTPS с включённым интернетом.</li><li>Дождитесь надписи «Офлайн готов». Все ${fmt(records.length)} ячейки и сам сайт будут сохранены.</li><li><b>Android, Chrome:</b> меню ⋮ → «Добавить на главный экран» или «Установить приложение».</li><li><b>iPhone, Safari:</b> «Поделиться» → «На экран “Домой”». Если есть переключатель «Открывать как веб-приложение», включите его.</li><li>Откройте иконку один раз с интернетом. Затем включите авиарежим и проверьте запуск.</li></ol><div class="actions">${installPrompt?btn('Установить сайт','install'):''}${registration?.waiting?btn('Обновить сайт','update','secondary'):''}</div><p class="tip" id="offline-detail">${offlineReady?'Файлы сайта сохранены. Можно проверять офлайн-запуск.':'Офлайн-копия ещё не подтверждена. Оставьте сайт открытым с интернетом.'}</p></section>
  <section class="panel"><h2>Что помогает запоминать</h2><p>Учите по одному ряду и окончанию короткими сериями. Сначала карточки, затем тест с вводом. Не угадывайте код по соседней ячейке: в исходном Excel PBV нужно проверять для каждого адреса.</p><p>Три верных ответа подряд означают «Выучена». При ошибке серия верных ответов сбрасывается, а ячейка попадает в повторение. Два верных ответа подряд убирают её из ошибок.</p><p>После верного ответа повтор назначается через 5 минут, затем через 1, 3 и 7 дней. Ошибки и просроченные повторения идут первыми; дальше — новые ячейки. Если их мало, серия дополняется ещё не подошедшими к сроку ячейками. В одной серии адреса не повторяются.</p></section>
  <section class="panel"><h2>Вопросы и ограничения</h2><details open><summary>Когда сайт работает без интернета?</summary><p>После первой полной загрузки и подтверждения «Офлайн готов». Работают справочник, карточки, тест, статистика и копирование прогресса. Первый запуск требует интернета. Браузер может очистить кэш, поэтому проверяйте офлайн-запуск заранее.</p></details><details><summary>Почему нужен HTTPS?</summary><p>Браузеры разрешают офлайн-хранилище сайта через service worker на HTTPS. Для разработки есть исключение: localhost на самом компьютере. Адрес вида http://192.168… на телефоне обычно не даёт офлайн-режим. Открытие index.html двойным нажатием через file:// не подходит.</p></details><details><summary>Где хранятся ответы?</summary><p>Локально в браузере (localStorage). Ответы не отправляются на сервер, аналитики нет. Другой браузер, адрес сайта или устройство получает отдельный прогресс. Приватный режим браузера не подходит для постоянного хранения.</p></details><details><summary>Можно ли отвечать голосом?</summary><p>В этой версии используется текстовое поле с цифровой клавиатурой. Распознавания и озвучивания речи нет, разрешение на микрофон не требуется. Системная диктовка клавиатуры зависит от телефона и может требовать интернет.</p></details><details><summary>Откуда взяты ячейки?</summary><p>${esc(dataset.source)}, лист «${esc(dataset.sheet)}». Проверено ${fmt(records.length)} уникальных адресов; ряды 03–07, окончания 11 и 21, PBV от 1 до 99. PBV в Excel числовые: единичный код показан как 1, без добавления нуля. В ответе 01 тоже принимается как 1. Адреса сохраняют начальные нули.</p></details><details><summary>Где опубликован сайт?</summary><p>Эта сборка готова для статического хостинга, включая GitHub Pages. Наличие файлов само по себе не означает публикацию. Репозиторий может быть приватным, но GitHub Pages обычно публикует сайт открыто; доступность публикации из приватного репозитория зависит от плана GitHub.</p></details></section><a class="help-link" href="#home">Вернуться на главную</a>`;
}
function render(){
  page=location.hash.slice(1)||'home';if(!['home','train','directory','stats','help'].includes(page))page='home';
  if(page!==lastPage){clearTimeout(toast.timer);$('#toast').hidden=true;}
  document.querySelectorAll('[data-tab]').forEach(a=>{if(a.dataset.tab===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  main.innerHTML=({home,directory,train,stats,help}[page])();
  if(page==='directory')drawDirectory();
  if(storageConflict)document.querySelectorAll('button[data-action],#answer-form button').forEach(b=>b.disabled=true);
  if(page!==lastPage){window.scrollTo(0,0);if(lastPage)main.focus({preventScroll:true});}lastPage=page;
}
function navigate(dest){if(location.hash==='#'+dest)render();else location.hash=dest;}
function replaceSession(){const s=state.session;return !(s&&s.index<s.ids.length)||confirm('Завершить текущую серию и выбрать новую? Уже записанные ответы сохранятся.');}
function start(){
  const ids=makeQueue(records,state,config);if(!ids.length)return toast('Нет подходящих ячеек. Измените фильтры.');
  state.session={mode:config.mode,ids,index:0,correct:0,wrong:0,answered:false,revealed:false,lastOk:null,onlyErrors:config.onlyErrors,row:config.row,ending:config.ending};save();navigate('train');
}
function answer(ok){
  if(storageConflict)return toast('Прогресс изменён в другой вкладке. Перезагрузите страницу.');
  const s=state.session;if(!s||s.answered||s.index>=s.ids.length)return;
  if(s.mode==='cards'&&!s.revealed)return;
  recordAnswer(state,s.ids[s.index],ok,s.mode);s[ok?'correct':'wrong']++;s.answered=true;s.lastOk=ok;save();render();
  $('[data-action="next"]')?.focus({preventScroll:true});
}
function exportProgress(){
  const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='pbv-progress-'+localDay()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
document.addEventListener('click',async e=>{
  const mode=e.target.closest('[data-mode]');if(mode){if(!replaceSession()){e.preventDefault();return;}config.mode=mode.dataset.mode;config.onlyErrors=false;state.session=null;save();if(location.hash==='#train')render();}
  const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;
  if(storageConflict)return toast('Прогресс изменён в другой вкладке. Перезагрузите страницу.');
  switch(action){
    case 'open-train':navigate('train');break;
    case 'resume':navigate('train');break;
    case 'mode-cards':config.mode='cards';render();break;
    case 'mode-test':config.mode='test';render();break;
    case 'start':start();break;
    case 'configure':if(replaceSession()){state.session=null;save();navigate('train');}break;
    case 'repeat':if(replaceSession()){state.session=null;config.onlyErrors=true;config.row='';config.ending='';config.mode='test';save();navigate('train');}break;
    case 'reveal':state.session.revealed=true;save();render();$('[data-action="card-correct"]')?.focus({preventScroll:true});break;
    case 'card-correct':answer(true);break;
    case 'card-wrong':answer(false);break;
    case 'next':if(state.session?.answered){state.session.index++;state.session.answered=false;state.session.revealed=false;state.session.lastOk=null;save();render();$('#answer')?.focus({preventScroll:true});}break;
    case 'prev-page':dir.page--;drawDirectory();$('.directory-list').scrollIntoView({block:'start'});break;
    case 'next-page':dir.page++;drawDirectory();$('.directory-list').scrollIntoView({block:'start'});break;
    case 'clear-filters':dir={query:'',row:'',ending:'',page:0};render();$('#search')?.focus();break;
    case 'export':exportProgress();break;
    case 'import':$('#import-file').click();break;
    case 'reset':if(confirm('Удалить весь прогресс и текущую серию на этом устройстве? Сначала можно скачать резервную копию.')){state={...emptyState(),datasetId:dataset.datasetId};save();render();toast('Прогресс сброшен.');}break;
    case 'install':if(installPrompt){await installPrompt.prompt();installPrompt=null;if(page==='help')render();}break;
    case 'update':if(registration?.waiting){save();registration.waiting.postMessage('SKIP_WAITING');navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});}break;
  }
});
document.addEventListener('input',e=>{if(e.target.id==='search'){dir.query=e.target.value;dir.page=0;drawDirectory();}});
document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='dir-row'||t.id==='dir-ending'){dir[t.id==='dir-row'?'row':'ending']=t.value;dir.page=0;drawDirectory();}
  if(['train-row','train-ending','train-limit','only-errors'].includes(t.id)){
    const map={'train-row':'row','train-ending':'ending','train-limit':'limit','only-errors':'onlyErrors'};config[map[t.id]]=t.id==='only-errors'?t.checked:t.id==='train-limit'?Number(t.value):t.value;render();
  }
  if(t.id==='import-file'&&t.files[0]&&!storageConflict){
    try{const file=t.files[0];if(file.size>5e6)throw Error('Файл слишком большой (максимум 5 МБ).');const imported=validateState(JSON.parse(await file.text()),records,dataset.datasetId);if(confirm('Заменить текущий прогресс данными из файла?')){state=imported;save();render();toast('Прогресс восстановлен.');}}
    catch(err){toast(err instanceof SyntaxError?'Не удалось прочитать JSON-файл.':err.message);}finally{t.value='';}
  }
});
document.addEventListener('submit',e=>{
  if(e.target.id!=='answer-form')return;e.preventDefault();
  const value=normalizeAnswer($('#answer').value);if(value===null){$('#answer-error').textContent='Введите число от 1 до 99.';$('#answer').setAttribute('aria-invalid','true');$('#answer').focus();return;}
  answer(value===byId.get(state.session.ids[state.session.index]).pbv);
});
window.addEventListener('hashchange',()=>dataset&&render());
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;if(page==='help'&&dataset)render();});
window.addEventListener('storage',e=>{if(e.key===key||e.key===null){storageConflict=true;warn('Прогресс изменён в другой вкладке. Перезагрузите эту страницу перед следующим ответом.');document.querySelectorAll('button[data-action],#answer-form button').forEach(b=>b.disabled=true);}});
$('#connection').addEventListener('click',()=>navigate('help'));
function connection(){const el=$('#connection');el.textContent=offlineReady?(navigator.onLine?'Офлайн готов':'Без интернета'):(!window.isSecureContext?'Нужен HTTPS':navigator.onLine?'Офлайн не готов':'Нет офлайн-копии');el.classList.toggle('ready',offlineReady);}
window.addEventListener('online',connection);window.addEventListener('offline',connection);
async function setupOffline(){
  if(!('serviceWorker'in navigator)||!window.isSecureContext){connection();return;}
  try{
    registration=await navigator.serviceWorker.register('./sw.js');
    const reg=await navigator.serviceWorker.ready;
    const channel=new MessageChannel();channel.port1.onmessage=e=>{offlineReady=e.data===true;connection();const detail=$('#offline-detail');if(detail)detail.textContent=offlineReady?'Файлы сайта сохранены. Можно проверять офлайн-запуск.':'Офлайн-копия неполная. Подключитесь к интернету и перезагрузите сайт.';};
    reg.active.postMessage('CHECK_CACHE',[channel.port2]);
    registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller){toast('Есть обновление сайта. Откройте помощь для установки.');if(page==='help')render();}});});
  }catch{connection();toast('Не удалось сохранить сайт офлайн. Попробуйте перезагрузить с интернетом.');}
}
async function init(){
  try{
    if(location.protocol==='file:')throw Error('Откройте сайт через локальный сервер или HTTPS. Запуск двойным нажатием на index.html не поддерживается.');
    const response=await fetch('./data.json');if(!response.ok)throw Error('Не удалось загрузить таблицу ячеек.');
    dataset=await response.json();records=dataset.records;if(!Array.isArray(records)||!records.length)throw Error('Таблица ячеек пуста.');
    byId=new Map(records.map(r=>[r.id,r]));key='pbv-trainer-v1:'+dataset.datasetId;state=load();
    // Detect blocked storage before the user answers, without replacing an unreadable saved copy.
    try{localStorage.setItem(key+':probe','1');localStorage.removeItem(key+':probe');}catch{warn('Хранилище браузера недоступно: прогресс исчезнет после закрытия. Скачивайте резервную копию в разделе «Прогресс».');}
    render();connection();setupOffline();
  }catch(err){main.innerHTML=`<section class="panel"><h1>Не удалось открыть тренажёр</h1><p>${esc(err.message)}</p><p>Для первого запуска нужен интернет. Инструкция запуска есть в пакете приложения.</p><button class="btn" id="retry">Попробовать снова</button></section>`;$('#retry').onclick=()=>location.reload();}
}
init();
