# حكاوي الميدان | محاكاة ميدان الجلاء

المشروع بيختبر هل أربع وحدات تحكم محلية تقدر تقلّل انتظار العربيات وتخلّي الميدان يفضى أسرع من الإشارات الثابتة. المحاكاة شغّالة على **Eclipse SUMO 1.28.0**. بيئة سلمى جاهزة لتدريب الـDQN، ونتائج المقارنة المنشورة هنا تخص سياسات المرور المرجعية.

## التشغيل

1. ثبّت SUMO 1.28.0 وPython 3.9 أو أحدث. اضبط `SUMO_HOME` على مجلد تثبيت SUMO أو ضيف مجلد `bin` لـ`PATH`. مكتبتا TraCI وsumolib موجودتين مع بيئة المشروع.
2. على ويندوز افتح `Start.cmd` من فولدر السيناريو المطلوب عشان تشوف العربيات في واجهة **SUMO الأصلية**. على أي نظام تقدر تشغّل المثال من جذر الريبو بالأمر `python scenarios/galaa/03-Multi-Agent-RL/demo.py`.
3. لبدء شغل التدريب، استخدم `GalaaEnv` من `src.env.traffic_env`. دليل سلمى فيه مثال كامل لـ`reset` و`step`، والبذور، وشكل الملاحظة والمكافأة وسجل القرارات. [دليل تسليم البيئة](data/final/HANDOFF.md)

## السيناريوهات المرجعية

التلات نسخ بتستخدم نفس ملف الرحلات الأصلي للـ٤٤٤ عربية. زمن التشغيل محسوب لحد وصول آخر عربية، بخطوة ٠٫١ ثانية وبذرة `23423`.

| السيناريو | التحكم | النتيجة المرجعية |
| --- | --- | --- |
| [من غير إشارات](scenarios/galaa/01-No-Signals/) | أولوية المرور عند التقاطعات | ٤٤٤ وصلت في ١٢٤٥٫٨ ثانية، صفر تصادمات |
| [إشارات ثابتة](scenarios/galaa/02-Fixed-Signals/) | ٦٠ ثانية أخضر و٣ ثواني انتقال | ٤٤٤ وصلت في ١٦١٨٫٣ ثانية، صفر تصادمات |
| [بيئة الوكلاء](scenarios/galaa/03-Multi-Agent-RL/) | وكيل لكل من التحرير والمساحة وشارل ديجول والكوبري | عند تطبيق الجدول الثابت، طابق وقت وصول كل عربية سجل الإشارات الثابتة |

[تقرير المقارنة وتوزيع الرحلات](scenarios/galaa/Report.html) · [دليل ربط الوكلاء](scenarios/galaa/03-Multi-Agent-RL/Guide.html)

## ملفات شغل الفريق

| المسار | هتلاقي فيه إيه |
| --- | --- |
| [src/env](src/env/) | مدخل بيئة التدريب وقارئ اللقطات عند وقت محدد |
| [data/final/scenarios](data/final/scenarios/) | ملفات الطلب الخفيف والمتوسط والتقيل، والمولّد والـmanifest المعتمد |
| [config.yaml](config.yaml) | مسارات السيناريوهات وإعدادات التشغيل المسلّمة |
| [data/final](data/final/) | سجل العرض، جدول البذور وبصمات الملفات، وعدد العربيات عند نهاية الحلقة |
| [scripts/run_trace.py](scripts/run_trace.py) | إعادة توليد سجل السيناريو الخفيف بسياسة تثبيت المرحلة صفر |
| [tests](tests/) | اختبارات استلام البيئة وإعادة تشغيل المقارنة المرجعية |
| [src/agents](src/agents/) و[src/train.py](src/train.py) | التاسك 4: الـ baselines والـ DQN والـ SARSA بواجهة `act(obs, mask)` موحدة، وتدريبهم |
| [models](models/) و[reports/task4](reports/task4/) | الموديلات المتجمدة، ومقارنة الـ held-out، والرسومات، وسجل القرارات لزينب. [شرح التاسك 4 وأوامر التشغيل](docs/task4-implementation.md) |
| [docs/team-plan.pdf](docs/team-plan.pdf) | خطة توزيع الشغل الأصلية. الملفات اللي اتسلّمت فعليًا موضحة في دليل البيئة |

## التحقق من النسخة

```sh
python tests/task3_acceptance.py
python tests/verify_galaa.py
python -m src.env.snapshot --time-seconds 21
```

الأمر الأول بيراجع بيانات الطلب وتسجيل قرارات الوكلاء ومواقع العربيات. التاني بيعيد تشغيل المقارنة وبيطابق وصول الـ٤٤٤ عربية. التالت بيعرض لقطة من السجل المحفوظ. [تفاصيل اختبارات الاستلام](docs/task3-acceptance.md)

## Task 5

[Evaluation, XAI results, reproduction commands and demo status](reports/task5/README.md)

### تفسير قرار من تشغيل جديد

شغّل الأمرين من جذر المشروع. الأول بيحفظ جدول النتائج وسجلات القرارات في مجلد التجربة. التاني بيطلع JSON للواجهة من نفس صف التقييم، وفيه معرّف التجربة والإشارة والمرحلة اللي اتنفذت وقاعدة الشجرة.

```sh
python -m src.evaluate_rl --policies models/dqn/main/best --levels medium --horizon 153 --log-decisions --output-dir reports/gui-run
python -m src.xai.explain --runs reports/gui-run/runs.csv --policy dqn --demand-seed 24324 --agent tahrir --step 51
python -m src.rl.plots --runs reports/gui-run/runs.csv
```

الوكيل بياخد قرار كل ٣ ثواني. اختار مدة من مضاعفات ٣ لحد ٣٦٠٠ ثانية. كل صف في الجدول الجديد فيه بصمة ملف الرحلات ومسار سجل القرارات الخاص بيه. تفسير الشجرة متاح للموديلات المنشورة اللي اتدرّبت لها الأشجار.

## Live cartoon city dashboard

Run `python -m src.live.server --port 8831` from the repository root with the project dependencies and SUMO 1.28.0 installed, or double-click `Start-Cartoon-City.cmd` on Windows. Open <http://127.0.0.1:8831>. The scene uses the medium test route (444 trips, demand seed 24324, SUMO seed 13) and four frozen DQN controllers. The display starts after 150 simulated seconds and restarts when the episode ends.

The orbit, overhead and vehicle cameras share live TraCI positions. Building footprints come from OpenStreetMap and Overture. Heights, facades and landscaping are illustrative. The packaged scene runs offline and falls back to the overhead camera on devices without WebGL.

The decision panel shows the most recently completed control step with its pre-action observation, requested and executed phases, reward, timing guard and surrogate rule. Archived DQN and SARSA examples are selectable separately. Feature sensitivity, two-choice surrogate fidelity and light/medium/heavy evaluation results come from the checked-in Task 5 reports. Waiting time includes insertion delay and unfinished trips. The demand selector filters the evaluation table only.
