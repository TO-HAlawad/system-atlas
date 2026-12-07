// Interface strings. Content comes from the model in whatever language the
// skill wrote it; only the chrome is translated here. To add a language, copy
// the "en" block, translate the values and add it under its language tag.

export const STRINGS = {
  en: {
    tabMap: 'Map', tabJourney: 'Journeys', tabFail: 'What if it breaks', tabGuides: 'Guides', tabWords: 'Words',
    view3d: '3D', viewDiagram: 'Diagram', viewOutline: 'Outline', viewMatrix: 'Who talks to whom',
    levelSimple: 'Simple', levelBoth: 'Both', levelTech: 'Technical', level: 'Detail',
    theme: 'Theme', export: 'Export', search: 'Find a part…', views: 'Views',
    exJson: 'Model (JSON)', exMermaid: 'Mermaid diagram', exMarkdown: 'Markdown document', exText: 'Plain-text map',
    plainTag: 'In plain words', techTag: 'Real name and where it lives',
    back: 'Back to the map', talksTo: 'Who does it talk to?', sendsTo: 'sends to', receivesFrom: 'receives from',
    kSync: 'asks and waits', kAsync: 'leaves a message', kData: 'data', kDeploy: 'deploy / alert', kLink: 'link only',
    seenIn: 'Seen in', assumed: 'Assumed, not found in the code', replicas: 'copies running',
    breakIt: 'What if this breaks?', partOf: 'Appears in journeys',
    mapIntro: 'The map is laid out in the order a request travels, front to back.', layerCol: 'Layer', whatCol: 'What it is', countCol: 'Parts',
    clickHint: 'Click any box to see what it is.', goJourney: 'Follow a request step by step',
    pickJourney: 'Pick a journey', steps: 'Steps', step: 'Step', of: 'of', prev: 'Back', next: 'Next', restart: 'From the start', play: 'Play', pause: 'Pause',
    journeyDone: 'End of this journey. Try another one above.', noJourneys: 'No journeys were written for this system.',
    failTitle: 'If something breaks, what happens?', failPick: 'Pick something to switch off, or click any box in the map:', failAllOn: 'Everything on',
    breaks: 'Stops working', survives: 'Keeps working', affectedList: 'Affected',
    failHint: 'The broken part gets a cross. Parts that depend on it fade.',
    predicted: 'Predicted from the design, not measured on the live system.',
    estimated: 'Nobody wrote this one up. The faded parts are simply the ones that call it directly, so treat this as a first guess.',
    estimatedNone: 'Nothing calls this part directly, so nothing else should notice.',
    hasCopies: 'It runs as {n} copies, so one copy failing should not be noticed.',
    guidesTitle: 'Guides', ghostNote: 'Dashed, see-through boxes do not exist yet. They show what this guide would add.',
    wordsTitle: 'Words', noWords: 'No glossary was written for this system.',
    camLeft: 'Rotate left', camRight: 'Rotate right', camUp: 'Look from higher', camDown: 'Look from lower', camIn: 'Zoom in', camOut: 'Zoom out', camTop: 'Top view', camReset: 'Reset',
    sceneHint: 'Drag to rotate · Shift-drag to move · Wheel to zoom · Click a box',
    fullscreen: 'Fullscreen', exitFull: 'Exit', explorer: 'Explorer', exitExplorer: 'Hide explorer', exParts: 'Parts', exFiles: 'Files', noFiles: 'No files are recorded in this map.',
    planHint: 'Drag to move · Wheel to zoom · Click a box', diagramAria: 'Diagram of the system. Drag to move, wheel to zoom, arrow keys also work.',
    sceneAria: '3D scene of the parts of the system. Use the buttons under the scene to rotate and zoom. Everything shown is also written in the panel and in the Outline view.',
    minimap: 'Mini-map', legendSync: 'asks and waits', legendAsync: 'leaves a message', legendData: 'data', legendDeploy: 'deploy / alert',
    outlineTitle: 'Outline', matrixTitle: 'Who talks to whom', matrixHint: 'Read across: the part on the left talks to the part at the top.',
    noMatch: 'Nothing matches.', notes: 'Good to know', fallback: 'Showing the simple 3D view because WebGL is not available here.',
    madeWith: 'Made with System Atlas by H-Log', generated: 'Generated', inferredCount: '{n} parts are assumptions, marked as such.',
  },
  ar: {
    tabMap: 'الخريطة', tabJourney: 'الرحلات', tabFail: 'لو تعطّل شيء', tabGuides: 'أدلّة', tabWords: 'قاموس الكلمات',
    view3d: 'ثلاثي الأبعاد', viewDiagram: 'مخطط', viewOutline: 'نص', viewMatrix: 'مين يكلّم مين',
    levelSimple: 'مبسّط', levelBoth: 'الاثنان', levelTech: 'تقني', level: 'مستوى الشرح',
    theme: 'الشكل', export: 'تصدير', search: 'ابحث عن جزء…', views: 'طرق العرض',
    exJson: 'النموذج (JSON)', exMermaid: 'مخطط Mermaid', exMarkdown: 'مستند Markdown', exText: 'خريطة نصية',
    plainTag: 'ببساطة', techTag: 'الاسم الحقيقي وأين في الكود',
    back: 'رجوع إلى الخريطة', talksTo: 'مع مين يتكلم؟', sendsTo: 'يرسل إلى', receivesFrom: 'يستقبل من',
    kSync: 'يسأل وينتظر', kAsync: 'يترك رسالة', kData: 'بيانات', kDeploy: 'نشر / تنبيه', kLink: 'رابط فقط',
    seenIn: 'شوهد في', assumed: 'افتراض، غير موجود في الكود', replicas: 'نسخ تعمل',
    breakIt: 'ماذا لو تعطّل هذا؟', partOf: 'يظهر في الرحلات',
    mapIntro: 'الخريطة مرتّبة بنفس ترتيب سير الطلب، من الأمام إلى الخلف.', layerCol: 'الطبقة', whatCol: 'ما هي', countCol: 'الأجزاء',
    clickHint: 'اضغط أي مكعب لتعرف ما هو.', goJourney: 'تتبّع طلبًا خطوة بخطوة',
    pickJourney: 'اختر رحلة', steps: 'الخطوات', step: 'الخطوة', of: 'من', prev: 'السابق', next: 'التالي', restart: 'من البداية', play: 'تشغيل', pause: 'إيقاف',
    journeyDone: 'انتهت الرحلة. جرّب رحلة أخرى من الأعلى.', noJourneys: 'لم تُكتب رحلات لهذا النظام.',
    failTitle: 'لو تعطّل شيء، ماذا يحدث؟', failPick: 'اختر شيئًا تطفئه، أو اضغط أي مكعب في الخريطة:', failAllOn: 'شغّل الكل',
    breaks: 'يتعطل', survives: 'يبقى يعمل', affectedList: 'المتأثرون',
    failHint: 'الجزء المعطّل تظهر عليه علامة ✕، والأجزاء المعتمدة عليه تبهت.',
    predicted: 'توقّع من التصميم، وليس قياسًا على النظام الحي.',
    estimated: 'لم يكتب أحد شرحًا لهذا العطل. الأجزاء الباهتة هي فقط التي تناديه مباشرة، فاعتبره تخمينًا أوليًا.',
    estimatedNone: 'لا شيء ينادي هذا الجزء مباشرة، فلن يلاحظ غيره شيئًا.',
    hasCopies: 'يعمل بـ {n} نسخ، فتعطّل نسخة واحدة لن يُلاحظ.',
    guidesTitle: 'أدلّة', ghostNote: 'المكعبات المتقطعة الشفافة غير موجودة بعد. هي ما سيضيفه هذا الدليل.',
    wordsTitle: 'قاموس الكلمات', noWords: 'لم يُكتب قاموس لهذا النظام.',
    camLeft: 'تدوير لليسار', camRight: 'تدوير لليمين', camUp: 'نظرة من أعلى', camDown: 'نظرة من الجنب', camIn: 'تكبير', camOut: 'تصغير', camTop: 'من فوق', camReset: 'إعادة',
    sceneHint: 'اسحب للتدوير · Shift مع السحب للتحريك · العجلة للتكبير · اضغط أي مكعب',
    fullscreen: 'ملء الشاشة', exitFull: 'خروج', explorer: 'المستكشف', exitExplorer: 'إخفاء المستكشف', exParts: 'الأجزاء', exFiles: 'الملفات', noFiles: 'لا توجد ملفات مسجّلة في هذه الخريطة.',
    planHint: 'اسحب للتحريك · العجلة للتكبير · اضغط أي مكعب', diagramAria: 'مخطط النظام. اسحب للتحريك، العجلة للتكبير، وأسهم لوحة المفاتيح تعمل أيضًا.',
    sceneAria: 'مشهد ثلاثي الأبعاد لأجزاء النظام. استعمل الأزرار تحت المشهد للتدوير والتكبير. كل ما في المشهد مكتوب أيضًا في اللوحة وفي عرض النص.',
    minimap: 'خريطة مصغّرة', legendSync: 'يسأل وينتظر', legendAsync: 'يترك رسالة', legendData: 'بيانات', legendDeploy: 'نشر / تنبيه',
    outlineTitle: 'عرض نصي', matrixTitle: 'مين يكلّم مين', matrixHint: 'اقرأ أفقيًا: الجزء في أول الصف يكلّم الجزء في رأس العمود.',
    noMatch: 'لا توجد نتائج.', notes: 'ملاحظات مهمة', fallback: 'يُعرض المشهد المبسّط لأن WebGL غير متوفر هنا.',
    madeWith: 'صُنع بـ ⁦System Atlas by H-Log⁩', generated: 'تاريخ الإنشاء', inferredCount: '{n} من الأجزاء افتراضات، ومعلَّمة بذلك.',
  },
};

export function makeT(lang) {
  const base = String(lang || 'en').toLowerCase().split('-')[0];
  const table = STRINGS[base] || STRINGS.en;
  return (key, vars) => {
    let s = table[key] !== undefined ? table[key] : STRINGS.en[key] !== undefined ? STRINGS.en[key] : key;
    if (vars) Object.keys(vars).forEach((k) => { s = s.replace('{' + k + '}', vars[k]); });
    return s;
  };
}
