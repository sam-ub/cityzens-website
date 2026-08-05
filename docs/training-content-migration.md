# Training content migration audit

Source: https://cityzens.urbanbetter.science

## Coverage

| Track | Legacy modules | Legacy items | Exported posts | Lesson bodies | Quizzes with questions |
| --- | ---: | ---: | ---: | ---: | ---: |
| run-tracker | 4 | 28 | 28 | 25 | 3 |
| run-leader | 8 | 109 | 109 | 103 | 6 |

## Asset status

- Legacy-hosted assets still requiring a local copy: 0
- Assets rewritten to local training paths: 178

## Outstanding items

- Legacy posts not yet exported: 0
- Exported lessons without a body or video: 0
- Quizzes without authoritative legacy questions: 0

## Applied legacy title mappings

46 developing-site labels differ from the legacy source and are overridden in the training interface.

- tracker-03-01: legacy “Welcome to Module 3: Air pollution: Health, monitoring it and climate change”; developing “Welcome to Module 3: Air pollution: health, monitoring and climate change”
- tracker-03-09: legacy “Quiz: Air pollution: Health, monitoring it and climate change”; developing “Quiz: Air pollution: health, monitoring and climate change”
- leader-02-05: legacy “Highlight”; developing “Highlight: pollutant types”
- leader-02-06: legacy “What are the common types of air pollutants? (cont)”; developing “What are the common types of air pollutants? (continued)”
- leader-02-07: legacy “Highlight”; developing “Highlight: pollution sources”
- leader-02-10: legacy “Highlight”; developing “Highlight: public-space features”
- leader-02-12: legacy “Highlight”; developing “Highlight: physical activity and exposure”
- leader-02-13: legacy “Quiz: A deeper dive into air pollution: Health, monitoring it and climate change”; developing “Quiz: A deeper dive into air pollution: health, monitoring and climate change”
- leader-03-05: legacy “Highlight”; developing “Highlight: defining the question”
- leader-03-06: legacy “Data and hypothesis (cont)”; developing “Data and hypothesis (continued)”
- leader-03-07: legacy “Highlight”; developing “Highlight: evidence”
- leader-03-08: legacy “Data and hypothesis (cont)”; developing “Data and hypothesis in practice”
- leader-03-10: legacy “Highlight”; developing “Highlight: generating ideas”
- leader-03-11: legacy “Diverge, converge, and park (cont)”; developing “Diverge, converge and park (continued)”
- leader-03-12: legacy “Highlight”; developing “Highlight: making decisions”
- leader-04-04: legacy “Highlight”; developing “Highlight: participant communication”
- leader-04-05: legacy “Pre-run planning (cont)”; developing “Pre-run planning (continued)”
- leader-04-06: legacy “Highlight”; developing “Highlight: equipment checks”
- leader-04-07: legacy “Pre-run planning (cont)”; developing “Pre-run roles and logistics”
- leader-04-09: legacy “Highlight”; developing “Highlight: safety and data quality”
- leader-04-10: legacy “During the run (cont)”; developing “During the run (continued)”
- leader-05-03: legacy “Step-by-step canvas guide for data analysis session”; developing “Step-by-step canvas guide for a data analysis session”
- leader-05-05: legacy “Highlight”; developing “Highlight: observations”
- leader-05-12: legacy “Step-by-step canvas guide for data analysis session (cont)”; developing “From insight to key message”
- leader-05-13: legacy “Highight”; developing “Highlight: key messages”
- leader-05-14: legacy “Step-by-step canvas guide for data analysis session (cont)”; developing “From message to recommendation”
- leader-05-15: legacy “Highlight”; developing “Highlight: recommendations”
- leader-05-16: legacy “Step-by-step canvas guide for data analysis session (cont)”; developing “Planning the output”
- leader-06-05: legacy “Highlight”; developing “Highlight: the central message”
- leader-06-06: legacy “Concept (cont)”; developing “Concept (continued)”
- leader-06-07: legacy “Highlight”; developing “Highlight: a clear narrative”
- leader-06-08: legacy “Concept (cont)”; developing “Concept in practice”
- leader-06-11: legacy “Highlight”; developing “Highlight: content choices”
- leader-06-12: legacy “Content (cont)”; developing “Content (continued)”
- leader-06-13: legacy “Highlight”; developing “Highlight: distribution”
- leader-06-14: legacy “Content (cont)”; developing “Content planning”
- leader-07-06: legacy “Highlight”; developing “Highlight: stakeholder mapping”
- leader-07-07: legacy “Know your stakeholders (cont)”; developing “Know your stakeholders (continued)”
- leader-07-08: legacy “Highlight”; developing “Highlight: influence and interest”
- leader-07-09: legacy “Know your stakeholders (cont)”; developing “Stakeholder communication”
- leader-07-10: legacy “Highlight”; developing “Highlight: tailoring the message”
- leader-07-11: legacy “Know your stakeholders (cont)”; developing “Building an engaged community”
- leader-07-12: legacy “Highlight”; developing “Highlight: participation”
- leader-07-15: legacy “Highlight”; developing “Highlight: message discipline”
- leader-07-17: legacy “Highlight”; developing “Highlight: bonfires, fireworks and wildfires”
- leader-07-18: legacy “Quiz: Storytelling: Crafting effective stories for #Cityzens4CleanAir”; developing “Quiz: Precision advocacy and public engagement strategies”

The player uses legacy titles when a source mapping is available; route slugs remain stable for compatibility.

## Version-control boundary

- Raw authenticated HTML, XML-RPC responses, scrape caches and migration logs are excluded from Git.
- `src/data/training-curriculum.generated.json` contains the verified curriculum mapping used by the application.
- `src/data/training-content.generated.json` contains sanitized, deployable lesson content—not raw page captures.
