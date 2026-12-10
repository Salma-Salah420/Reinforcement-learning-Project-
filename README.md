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

## Live 3D web demonstration

Install the project dependencies and configure SUMO as described above. From the repository root, run:

```sh
python -m src.live.server --port 8831
```

On Windows, `Start-Cartoon-City.cmd` starts the same server. Open the [3D world](http://127.0.0.1:8831/) for the orbit, overhead and vehicle-follow cameras. The server runs all four frozen DQN controllers on the medium test route (444 scheduled trips, demand seed 24324, SUMO seed 13) and publishes traffic after 150 simulated seconds.

Open the [analysis dashboard](http://127.0.0.1:8831/classic) to inspect current DQN decisions, recorded DQN and SARSA examples, surrogate rules, feature importance and the saved evaluation. The demand filter selects rows in the comparison table. To run both controllers side by side in the terminal, use `python -m src.demo_policies`.

A fresh checkout includes the full low-poly display. The project generates Dokki-inspired apartment blocks, storefronts, street trees and a varied vehicle fleet in [built-in-models.js](src/live/world/built-in-models.js). These models run offline with the local server and require no asset downloads.

### Art credits and optional local assets

The first detailed preview used two CGTrader packs by **[ilkhom23](https://www.cgtrader.com/designers/ilkhom23)**. Their source listings are below. For a local preview with those optional packs, place your downloaded files at these ignored paths and restart the server:

| Local file | Source |
| --- | --- |
| `src/live/world/models/city/city.fbx` | [Low Poly City Pack 01 Collection](https://www.cgtrader.com/free-3d-models/exterior/cityscape/low-poly-city-01-ready-collection) |
| `src/live/world/models/cars/cars.fbx` | [Low Poly Cars Vol 01](https://www.cgtrader.com/free-3d-models/car/concept-car/cars-pack-41-objects-cars-tyres-trucks-lowpoly) |
| `src/live/world/models/textures/color_1024x1024.jpg` | Optional color atlas used by the original preview |

The packed FBX files and atlas are subject to the [CGTrader model license](https://help.cgtrader.com/hc/en-us/articles/360015124437-Royalty-Free-License).
