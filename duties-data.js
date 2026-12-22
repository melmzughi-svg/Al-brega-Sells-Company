/* ===== سجل مهام الإدارات (Department duties book) =====
   This file holds the duties of the departments whose source documents arrived AFTER Board
   decision No. (160) of 2026 (the decision itself is already in index.html: ORG_DECREE / ORG_DUTIES).

   ── To add a department when its document arrives ──
   1. Find the unit id in ORG_ROWS (index.html), e.g. 'w-fol' for «قسم المتابعة غ.ج».
   2. Copy one block below, change `unit`, `src`, `lead`, `items` (and `subs`/`job` if any).
      Each item is [area tag, duty text, English tag, English text, flag]; flag 'u' = unclear in the scan
      (shown with an «تدقيق» badge until someone confirms it).
   3. Save, reload. The department appears everywhere: duties centre, org chart, records, assignments,
      dashboards, PDF and Excel exports.
   Admins can also add or correct a department from inside the system (مهام الإدارات ← إضافة مهام إدارة);
   those entries are stored in Firestore `duties/<unitId>` and override this file for that unit. */
"use strict";
/* مكتب متابعة المبيعات: قسم المعلومات وتحليل الأداء ووحدات المتابعة الست، من نماذج جمع معلومات الوظيفة
   (إعداد مكتب متابعة مبيعات الإدارة العامة) والهيكل التنظيمي للمكتب، ومطابقة لقرار مجلس الإدارة رقم (217) لسنة 2026م.
   أسماء شاغلي الوظائف لا تُكتب هنا: تُستورد من الإعدادات في config/orgPeople (people و holder). */
function FO_SUBS(){
  const rcv='2026-11-09',note='إعداد مكتب متابعة مبيعات الإدارة العامة للمبيعات والشؤون التجارية والتحصيلات',noteEn='Prepared by the Sales Follow-up Office';
  const src=(t,e)=>({kind:'job',title:'نموذج جمع معلومات الوظيفة: '+t,en:'Job information form: '+e,note,noteEn,received:rcv});
  const peers=[['الوظائف المناظرة ذات نفس المستوى الإداري أو الفني','إتمام كافة المهام المناط بها القسم','يومي ومستمر','Peer jobs at the same administrative or technical level','Complete all the tasks entrusted to the section','Daily, continuous']];
  const env=['بيئة عمل آمنة ومستقرة وواضحة (مكتب متكامل)','Safe, stable and clear work environment (fully equipped office)'];
  const personal=[['المرونة','Flexibility'],['الدقة','Accuracy'],['الإلمام بكل جوانب الوظيفة','Command of every aspect of the job']];
  const toOffice=['رئيس مكتب متابعة مبيعات الإدارة العامة للمبيعات والشؤون التجارية','Head, Sales Follow-up Office'];
  const UNITS=[['طرابلس','Tripoli'],['السرير','Sarir'],['مصراتة','Misrata'],['الزاوية','Zawiya'],['سبها','Sabha']];
  const out={};
  out['gm-fo-ip']={src:src('رئيس قسم المعلومات وتحليل الأداء','Head, Information & Performance Analysis Section'),
    purpose:[['تحليل وتقييم الأداء للإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية والتحصيلات.','Analyse and evaluate the performance of the departments of the General Administration for Sales, Commercial Affairs & Collections.']],
    lead:'يختص قسم المعلومات وتحليل الأداء بتحليل التقارير الصادرة من الإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية والتحصيلات، ويتولى ما يلي:',
    leadEn:'The Information & Performance Analysis Section analyses the reports issued by the departments of the General Administration, and is responsible for:',
    items:[
     ['التقارير','تجميع وتحليل التقارير والبيانات الواردة من الإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية.','Reports','Collect and analyse the reports and data received from the departments of the General Administration.'],
     ['تقييم الأداء','تجميع نتائج الأداء ومؤشرات الإنجاز، ورصد الانحرافات وبيان أسبابها مع الجهات المختصة.','Performance','Compile performance results and achievement indicators, detect deviations and explain their causes with the competent bodies.'],
     ['التقارير','إعداد التقارير التحليلية والدورية والمواقف التنفيذية ورفعها إلى رئيس قسم متابعة مبيعات الإدارة العامة للمبيعات والشؤون التجارية.','Reports','Prepare analytical and periodic reports and execution status updates and submit them to the head of the Sales Follow-up Office.'],
     ['البيانات','متابعة كافة البيانات البيعية الخاصة بالمنتجات الرئيسية في الإدارة العامة للمبيعات.','Data','Follow up all sales data of the main products in the General Administration for Sales.'],
     ['الموازنة','متابعة تجميع الموازنة للزبائن والمشاركة في إعدادها مع الجهات ذات العلاقة.','Budget','Follow up compiling the customers’ budget and take part in preparing it with the bodies concerned.']],
    job:{title:'رئيس قسم المعلومات وتحليل الأداء',titleEn:'Head, Information & Performance Analysis Section',grade:'B5',
     reportsTo:'مدير الإدارة العامة للمبيعات والشؤون التجارية',reportsToEn:'Director, General Administration for Sales & Commercial Affairs',
     location:'طرابلس / مقر الشركة',locationEn:'Tripoli / Head office',
     structure:[['قسم','المعلومات وتحليل الأداء','Section','Information & Performance Analysis']].concat(UNITS.map(u=>['وحدة','متابعة وتقييم الأداء '+u[0],'Unit','Performance follow-up & evaluation, '+u[1]]),[['وحدة','النظم والمعلومات','Unit','Systems & Information']]),
     contacts:{internal:peers,external:'لا يوجد، وذلك حسب المهام المناط بها المكتب',externalEn:'None, given the office’s mandate'},
     supervises:UNITS.map(u=>['مشرف وحدة متابعة وتقييم الأداء '+u[0],'Supervisor, '+u[1]+' performance unit']).concat([['مشرف وحدة نظم المعلومات والبيانات','Supervisor, Information Systems & Data unit']]),
     qualification:['ليسانس لغة إنجليزية','Bachelor’s degree in English'],experience:['18 سنة في المجال المطلوب','18 years in the field'],
     training:[['دورات تدريبية في مجال ICDL المتقدم','Advanced ICDL courses'],['دورة تدريبية في Power BI','Power BI course'],['دورات تدريبية في مجال الجودة الشاملة','Total quality management courses'],
      ['دورات تدريبية في إعداد التقارير باللغتين العربية والإنجليزية','Report writing in Arabic and English'],['دورات تدريبية في الإدارة الإلكترونية','E-administration courses'],
      ['دورات تدريبية في تحليل البيانات','Data analysis courses'],['دورات وورش عمل في إعداد الخطط الاستراتيجية والتشغيلية','Courses and workshops on strategic and operational planning']],
     skills:{tech:[['إدارة الوقت','Time management'],['القدرة على تحليل البيانات','Data analysis'],['التعامل مع مختلف الوسائل والبرامج الذكية','Using various tools and smart software']],
      admin:[['القدرة على فهم المعارف العلمية والفنية المتعلقة بأعمال الإدارة','Understanding of the scientific and technical knowledge of management work']],personal},
     experienceAreas:[['العمل في المجال الإداري','Administrative work'],['العمل في مجال تحليل البيانات','Data analysis'],['العمل في مجال إعداد التقارير وتحليل البيانات ومقرر اجتماعات اللجان','Reporting, data analysis and committee secretary'],['العمل في مجال إعداد الخطط التشغيلية','Operational planning']],
     environment:env}};
  /* وحدات متابعة المبيعات في المناطق: نموذج واحد لكل وحدة بالمهام نفسها */
  const AREA=[['gm-fo-tr','طرابلس','Tripoli','طرابلس / مقر الشركة','Tripoli / Head office'],['gm-fo-br','السرير','Sarir','السرير / مقر الشركة','Sarir / Company site'],
   ['gm-fo-ms','مصراتة','Misrata','مصراتة / مقر الشركة','Misrata / Company site'],['gm-fo-zw','الزاوية','Zawiya','الزاوية / مقر الشركة','Zawiya / Company site'],
   ['gm-fo-sb','سبها','Sabha','سبها / مقر الشركة','Sabha / Company site']];
  AREA.forEach(([id,ar,en,loc,locEn])=>{const t='مشرف وحدة مبيعات '+ar,te='Supervisor, '+en+' Sales Unit';
    out[id]={src:src(t,te),purpose:[['الإشراف على متابعة وتقييم الأداء التشغيلي والإداري لأنشطة المبيعات بالمناطق التابعة للوحدة.','Supervise the follow-up and evaluation of the operational and administrative performance of sales activities in the unit’s areas.']],
     lead:'وحدة متابعة المبيعات '+ar+'، وتختص بما يلي:',leadEn:en+' Sales Follow-up Unit, responsible for:',
     items:[
      ['البيانات','تجميع البيانات الواردة من الإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية.','Data','Collect the data received from the departments of the General Administration.'],
      ['التقارير','استلام وتجميع التقارير الدورية الخاصة بنشاط المبيعات.','Reports','Receive and compile the periodic sales-activity reports.'],
      ['التكليفات','متابعة تنفيذ التوصيات والتكليفات الصادرة عن الإدارة العامة.','Assignments','Follow up the execution of the recommendations and assignments issued by the General Administration.'],
      ['مهام أخرى','القيام بأي مهام أخرى تدخل ضمن اختصاصه ويكلف بها من رئيسه المباشر.','Other','Carry out any other tasks within the unit’s remit assigned by the direct manager.'],
      ['التقارير','إعداد تقرير شهري عن نشاط المنطقة التابعة للوحدة.','Reports','Prepare a monthly report on the activity of the unit’s area.']],
     job:{title:t,titleEn:te,grade:'B6',reportsTo:toOffice[0],reportsToEn:toOffice[1],location:loc,locationEn:locEn,structure:[],
      contacts:{internal:peers,external:'لا يوجد، وذلك حسب المهام المناط بها الوحدة',externalEn:'None, given the unit’s mandate'},supervises:[],
      qualification:['بكالوريوس / ليسانس','Bachelor’s degree'],experience:['5–8 سنوات في المجال المطلوب','5–8 years in the field'],
      experienceAreas:[['العمل في المجال الإداري','Administrative work'],['العمل في مجال إعداد التقارير','Reporting'],['العمل في مجال المتابعة','Follow-up']],
      training:[['دورات حاسب آلي','Computer courses']],
      skills:{tech:[['التعامل مع كافة البرامج الذكية','Using all smart software']],admin:[['القدرة على المتابعة وإعداد التقارير البيعية','Follow-up and sales reporting']],personal},
      environment:env}}});
  out['gm-fo-is']={src:src('مشرف وحدة النظم والمعلومات والبيانات','Supervisor, Systems, Information & Data Unit'),
    purpose:[['الإشراف على تنظيم وإدارة البيانات والمعلومات المتعلقة بأنشطة البيانات وتطوير آلية تجميعها.','Supervise organising and managing the data and information of the data activities, and develop how they are collected.']],
    lead:'وحدة النظم والمعلومات والبيانات، وتختص بما يلي:',leadEn:'Systems, Information & Data Unit, responsible for:',
    items:[
     ['المنظومة','تطوير وتحديث منظومة جمع البيانات وإدخالها ومعالجتها بما يضمن دقتها واكتمالها.','System','Develop and update the data collection system, data entry and processing, ensuring the data are accurate and complete.'],
     ['قواعد البيانات','إعداد وتصميم قواعد بيانات إلكترونية لمؤشرات الأداء والمستهدفات.','Databases','Prepare and design electronic databases for performance indicators and targets.'],
     ['توحيد النماذج','العمل على توحيد النماذج والبيانات والتقارير الواردة من الإدارات التابعة للإدارة العامة للمبيعات.','Standard forms','Standardise the forms, data and reports received from the departments of the General Administration for Sales.'],
     ['مهام أخرى','القيام بأي مهام أخرى تدخل ضمن اختصاصه ويكلف بها من رئيسه المباشر.','Other','Carry out any other tasks within the unit’s remit assigned by the direct manager.']],
    job:{title:'مشرف وحدة النظم والمعلومات والبيانات',titleEn:'Supervisor, Systems, Information & Data Unit',grade:'B6',reportsTo:toOffice[0],reportsToEn:toOffice[1],
     location:'طرابلس / مقر الشركة',locationEn:'Tripoli / Head office',structure:[],
     contacts:{internal:peers,external:'لا يوجد، وذلك حسب المهام المناط بها الوحدة',externalEn:'None, given the unit’s mandate'},supervises:[],
     qualification:['بكالوريوس / ليسانس','Bachelor’s degree'],experience:['5–8 سنوات في المجال المطلوب','5–8 years in the field'],
     experienceAreas:[['العمل في المجال الإلكتروني وتصميم المنظومات','Electronic systems and system design'],['تطوير وتحديث قواعد البيانات','Developing and updating databases']],
     training:[['البرامج المتطورة وتصميم المنظومات وقواعد البيانات','Advanced software, system and database design']],
     skills:{tech:[['التعامل مع كافة البرامج الذكية وتصميم المنظومات','Using all smart software and designing systems']],admin:[['القدرة على المتابعة ومواكبة كل جديد','Follow-up and keeping up with new developments']],personal},
     environment:env}};
  return out}
window.DUTY_BOOK=[
 {unit:'gm-rep',
  src:{kind:'memo',title:'مذكرة داخلية: مهام قسم المتابعة والتقارير',en:'Internal memo: duties of the Follow-up & Reports Section',
       note:'مكتوبة بخط اليد ومُوقّعة من القسم',noteEn:'Handwritten and signed by the section',received:'2026-11-01'},
  lead:'يتولى قسم المتابعة والتقارير بالإدارة العامة للمبيعات والشؤون التجارية المهام الآتية:',
  leadEn:'The Follow-up & Reports Section of the General Administration for Sales & Commercial Affairs carries out the following duties:',
  items:[
   ['المتابعة','متابعة المواضيع مع الإدارات التابعة.','Follow-up','Follow up on subjects with the subordinate departments.'],
   ['توزيع المهام','متابعة توزيع المهام حسب الاختصاصات.','Task allocation','Follow up the allocation of tasks according to each unit’s competences.'],
   ['العقود','استلام العقود من إدارة العقود والتوثيق والموارد البشرية، وإحالتها للإدارات المختصة مع إبقاء نسخة للإدارة.','Contracts','Receive contracts from the Contracts & Documentation and Human Resources departments, refer them to the competent departments and keep a copy for the administration.','u'],
   ['التقارير','تجميع التقارير من الإدارات التابعة (يومية، شهرية، سنوية)، ومراجعتها وإحالتها للإدارات المختصة.','Reports','Collect the daily, monthly and annual reports of the subordinate departments, review them and refer them to the competent departments.'],
   ['الكميات','مراجعة قوائم الكميات المحالة من الصناعات.','Quantities','Review the quantity lists referred by the Ministry of Industry.','u'],
   ['توزيع المهام','توزيع المهام على الوحدات التابعة.','Task allocation','Distribute tasks to the subordinate units.']],
  /* records saved before these duties existed referred to the section's system pages (ORG_TASKS order) */
  legacy:{contracts:3,ext:1,needs:5,batches:5,dir:1},
  subs:{
   'gm-rep-a':{lead:'وحدة تحليل البيانات والكميات، وتختص بما يلي:',leadEn:'Data & Quantities Analysis Unit, responsible for:',items:[
     ['الكميات','استلام الطلبيات من الجهات للتزويد، وحساب الكمية الفعلية المستحقة.','Quantities','Receive supply orders from entities and calculate the actual quantity due.'],
     ['الكميات','تقديم أي ملاحظات وتقارير ومقترحات بشأن ضوابط الاحتساب.','Quantities','Submit notes, reports and proposals on the calculation rules.']]},
   'gm-rep-r':{lead:'وحدة التقارير، وتختص بما يلي:',leadEn:'Reports Unit, responsible for:',items:[
     ['العقود','متابعة توزيع العقود على الإدارات.','Contracts','Follow up the distribution of contracts to the departments.'],
     ['التقارير','مراجعة التقارير المقدمة من الإدارات وإحالتها.','Reports','Review the reports submitted by the departments and refer them.']]},
   'gm-rep-f':{lead:'وحدة المتابعة، وتختص بما يلي:',leadEn:'Follow-up Unit, responsible for:',items:[
     ['المتابعة','متابعة المواضيع الصادرة والواردة.','Follow-up','Follow up outgoing and incoming subjects.']]}}},

 {unit:'gm-fo',
  src:{kind:'job',title:'نموذج جمع معلومات الوظيفة: مدير مكتب متابعة المبيعات وتقييم الأداء',en:'Job information form: Manager, Sales Follow-up & Performance Evaluation Office',
       note:'إعداد مكتب متابعة مبيعات الإدارة العامة للمبيعات والشؤون التجارية والتحصيلات',noteEn:'Prepared by the Sales Follow-up Office',received:'2026-11-01'},
  purpose:[
   ['متابعة وتقييم الأداء للإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية والتحصيلات.','Monitor and evaluate the performance of the departments of the General Administration for Sales, Commercial Affairs & Collections.'],
   ['تحقيق الكفاءة والفاعلية من خلال المتابعة المستمرة لكافة أعمال وأنشطة الإدارات.','Achieve efficiency and effectiveness through continuous follow-up of all the departments’ work and activities.']],
  lead:'يلعب مكتب المتابعة وتقييم الأداء دورًا كبيرًا في الإشراف والمتابعة لكافة الأعمال والأنشطة والتقارير الصادرة من الإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية والتحصيلات، ويتولى ما يلي:',
  leadEn:'The Follow-up & Performance Evaluation Office plays a major role in supervising and following up all work, activities and reports issued by the departments of the General Administration, and is responsible for:',
  items:[
   ['التقارير','الإشراف على تجميع ومراجعة وتحليل التقارير والبيانات الواردة من الإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية والنشاط التجاري.','Reports','Supervise collecting, reviewing and analysing the reports and data received from the departments of the General Administration and its commercial activity.'],
   ['تقييم الأداء','تقييم نتائج الأداء ومؤشرات الإنجاز، ورصد الانحرافات وبيان أسبابها مع الجهات المختصة.','Performance','Evaluate performance results and achievement indicators, detect deviations and explain their causes with the competent bodies.'],
   ['التقارير','الإشراف على إعداد التقارير التحليلية والدورية والمواقف التنفيذية ورفعها إلى الإدارة العامة للمبيعات.','Reports','Supervise preparing analytical and periodic reports and execution status updates, and submit them to the General Administration for Sales.'],
   ['التكليفات','الإشراف على الموضوعات والتكليفات المحالة للمكتب، والتنسيق مع الجهات المعنية بشأن استيفاء البيانات والإجراءات المطلوبة.','Assignments','Supervise the subjects and assignments referred to the office, and coordinate with the bodies concerned to complete the required data and procedures.'],
   ['التحسين','تقديم التوصيات والمقترحات التي تسهم في تحسين الأداء ورفع كفاءة العمليات والتحصيل للجهات ذات العلاقة.','Improvement','Submit recommendations and proposals that improve performance and raise the efficiency of operations and collection.'],
   ['توزيع المهام','توزيع المهام على العاملين بالمكتب والإشراف على أدائهم، وضمان جودة وسرعة إنجاز الأعمال.','Task allocation','Distribute tasks to the office staff, supervise their performance and ensure quality and speed of delivery.'],
   ['البيانات','متابعة كافة البيانات البيعية الخاصة بالمنتجات الرئيسية في الإدارة العامة للمبيعات.','Data','Follow up all sales data of the main products in the General Administration for Sales.'],
   ['الموازنة','الإشراف على تجميع الموازنة للزبائن، والمشاركة في إعدادها مع الجهات ذات العلاقة.','Budget','Supervise compiling the customers’ budget and take part in preparing it with the bodies concerned.'],
   /* البنود 1–4 في النموذج الممسوح؛ أُضيفت في آخر القائمة حتى لا تتغير أرقام المهام في السجلات والتكليفات المحفوظة */
   ['التكليفات','متابعة كل ما يتعلق بالإجراءات والتكليفات والتوصيات الصادرة من المدير العام لكافة الإدارات التابعة للإدارة العامة للمبيعات والشؤون التجارية والنشاط التجاري.','Assignments','Follow up all procedures, assignments and recommendations issued by the Director General to the departments of the General Administration and its commercial activity.'],
   ['الجهات الرقابية','الرد على الجهات الرقابية بالتعاون مع الإدارات المختصة.','Oversight bodies','Respond to the oversight bodies in cooperation with the competent departments.'],
   ['المعالجة','تقديم الحلول المستعجلة والتوصيات والمقترحات للمشاكل الطارئة بالتنسيق مع الإدارات ذات العلاقة.','Problem solving','Provide urgent solutions, recommendations and proposals for emerging problems in coordination with the departments concerned.'],
   ['المستهدفات','المتابعة المستمرة مع الإدارات التابعة للإدارة العامة للمبيعات من أجل تسريع ومتابعة وتيرة الأداء وتحقيق المستهدفات.','Targets','Follow up continuously with the departments of the General Administration for Sales to speed up and track the pace of performance and meet the targets.']],
  job:{
   title:'مدير مكتب متابعة مبيعات وتقييم الأداء للإدارة العامة للمبيعات والشؤون التجارية',titleEn:'Manager, Sales Follow-up & Performance Evaluation Office',
   grade:'B3',reportsTo:'مدير الإدارة العامة للمبيعات والشؤون التجارية',reportsToEn:'Director, General Administration for Sales & Commercial Affairs',
   location:'طرابلس / مقر الشركة',locationEn:'Tripoli / Head office',
   structure:[['قسم','المعلومات وتحليل الأداء','Section','Information & Performance Analysis'],
    ['وحدة','متابعة وتقييم الأداء طرابلس','Unit','Performance follow-up & evaluation, Tripoli'],['وحدة','متابعة وتقييم الأداء السرير','Unit','Performance follow-up & evaluation, Sarir'],
    ['وحدة','متابعة وتقييم الأداء مصراتة','Unit','Performance follow-up & evaluation, Misrata'],['وحدة','متابعة وتقييم الأداء الزاوية','Unit','Performance follow-up & evaluation, Zawiya'],
    ['وحدة','متابعة وتقييم الأداء سبها','Unit','Performance follow-up & evaluation, Sabha'],['وحدة','النظم والمعلومات','Unit','Systems & Information']],
   contacts:{internal:[['الوظائف المناظرة ذات نفس المستوى الإداري أو الفني','إتمام كافة المهام المناط بها المكتب','يومي ومستمر','Peer jobs at the same administrative or technical level','Complete all the tasks entrusted to the office','Daily, continuous']],
     external:'لا يوجد، وذلك حسب المهام المناط بها المكتب',externalEn:'None, given the office’s mandate'},
   supervises:[['رئيس قسم المعلومات وتحليل الأداء','Head, Information & Performance Analysis'],['مشرف وحدة متابعة وتقييم الأداء طرابلس','Supervisor, Tripoli performance unit'],
    ['مشرف وحدة متابعة وتقييم الأداء السرير','Supervisor, Sarir performance unit'],['مشرف وحدة متابعة وتقييم الأداء مصراتة','Supervisor, Misrata performance unit'],
    ['مشرف وحدة متابعة وتقييم الأداء الزاوية','Supervisor, Zawiya performance unit'],['مشرف وحدة متابعة وتقييم الأداء سبها','Supervisor, Sabha performance unit'],
    ['مشرف وحدة نظم المعلومات والبيانات','Supervisor, Information Systems & Data unit']],
   qualification:['ماجستير إدارة وتنظيم','Master’s degree in Management & Organisation'],experience:['31 سنة في المجال المطلوب','31 years in the field'],
   training:[['البرامج الإحصائية','Statistical software'],['تحليل البيانات ومؤشرات الأداء','Data analysis and performance indicators'],['التخصص وحسب الاحتياج التدريبي','Specialised training as needed']],
   skills:{tech:[['إدارة الوقت','Time management'],['التفويض','Delegation'],['تحليل البيانات','Data analysis'],['التعامل مع مختلف الوسائل والبرامج','Using various tools and software'],['المتابعة واتخاذ القرار','Follow-up and decision making']],
     admin:[['فهم المعارف العلمية والفنية المتعلقة بإدارة الجودة','Understanding of quality-management knowledge'],['حسن إصدار القرار','Sound decision issuing'],['القدرة على اتخاذ القرار','Decision-making ability']],
     personal:[['المرونة','Flexibility'],['الدقة','Accuracy'],['الإلمام بكل جوانب الوظيفة','Command of every aspect of the job']]},
   environment:['بيئة عمل آمنة ومستقرة وواضحة (مكتب متكامل)','Safe, stable and clear work environment (fully equipped office)']},
  subs:FO_SUBS()}
];
