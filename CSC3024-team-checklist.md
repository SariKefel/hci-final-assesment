# CSC3024 | Clean-water delivery dashboard

Team planning checklist based on the September 2026 group assignment and marking rubric.
The tanker scenario, task breakdown, tools, testing plan and speaking times below are suggestions.
Use your own research, designs, test results and wording in the submission.

## Submission checks

From the assignment brief, pp. 1-2 and 4.

- [ ] Form a team of four or five from the same tutorial.
- [ ] Name a leader to assign tasks, track progress and submit on Elearn.
- [ ] Check Elearn for submission instructions and the deadline of **31 December 2026 at 11:59 pm**.
  The cover says Friday, but the date on both pages falls on Thursday.
- [ ] Use A4 portrait, 1-inch margins, Times New Roman 12 pt or Calibri 11 pt, 1.5 spacing and justified text.
- [ ] Stay within 5,000 words and use APA 7 throughout.
  The brief does not specify exclusions from the word count.
- [ ] Number and caption figures and tables, and refer to them in the text.
- [ ] Check similarity below 15% and AI detector score below 25%.
  The brief calls for revision and resubmission of flagged passages above 25%.
- [ ] Name the contributors in every report section and have everyone complete the [peer review](https://forms.gle/mtGwwNEXwtuHqydQ6).
- [ ] Test the prototype link from a second account and include the link alongside annotated screenshots.
- [ ] Upload the group recording to YouTube, verify access while signed out and share the link with your tutorial tutor and Dr. Hafizah.

## Report outline

Follow the order on pp. 3-4 of the brief.
The suggested body allocations total 4,200 words, leaving room for other text.

| Section | Suggested words | What to prepare |
| --- | ---: | --- |
| 1. Cover | | Subject code and name, title, group number, member names and IDs, submission date, signed and dated declaration |
| 2. Contents | | Section titles and page numbers |
| 3. Introduction | 950 | Dashboard concept, cited operational problem, target user profiles and a numbered Hierarchical Task Analysis (HTA) with at least one task per member |
| 4. Storyboard or wireframe | 450 | Static layouts or user scenarios, with annotations explaining key choices |
| 5. Development framework | 300 | Explain the choice of framework and how the group applied it |
| 6. Prototype | 800 | Clickable high-fidelity prototype, with report figures explaining interaction, layout, colour and feedback |
| 7. Usability evaluation | 1,050 | Heuristics, accessibility, task tests, findings and revisions |
| 8. Contribution of study | 500 | End-user benefits, practical value and a justified link to at least one UN SDG |
| 9. Conclusion | 150 | What the design achieved, remaining limitations and next test |
| 10. References | | APA 7 citations matched to reference entries |
| 11. Appendices, if needed | | Anonymised observation notes, task prompts and supporting figures |

The report rubric allocates 20% to ideation and user research, 30% to visualisation and prototype, 20% to usability, 20% to benefits and SDG alignment, and 10% to group work.

## Suggested scope and evidence

Design a desktop dashboard for a dispatcher coordinating water tankers during a supply disruption.
Keep the dispatcher's queue, fleet availability and delivery status connected throughout the prototype.
Treat drivers and site contacts as sources of updates and residents as beneficiaries.

- [The Star's coverage of Air Selangor](https://www.thestar.com.my/metro/metro-news/2021/10/10/why-are-there-scheduled-maintenance-work-for-water-assets) provides Malaysian context for tanker deployment and priority sites.
- [Research on truck-based drinking-water distribution](https://www.inderscience.com/info/e_inarticle.php?artid=99189) discusses the trade-off between efficiency and equity in China.
  Use it for the general allocation problem and distinguish the study setting from Malaysia.
- [UN SDG 6, target 6.1](https://sdgs.un.org/goals/goal6) concerns equitable access to safe, affordable drinking water.
  Explain how making overdue requests visible could support access.
  Usability tests can show whether people spot those requests.
  Measuring actual waiting times across communities would require operational data.

## Suggested tools

| Work | Tool | Output |
| --- | --- | --- |
| Report and sources | Word and Zotero | Shared report, figure captions and checked APA 7 references |
| Task analysis | draw.io or FigJam | Numbered HTA tree and optional user flow |
| Interface | Figma | Static wireframes, reusable components and linked high-fidelity screens |
| Evaluation | Spreadsheet and optional feedback form | Observations, results and changes by task |
| Recording | PowerPoint or Canva, then YouTube | One slide per speaker and an accessible group recording |

## Suggested HTA and prototype plan

**Goal 0** is to coordinate a clean-water delivery during an outage.
Replace the owner letters with names and expand each task into subtasks in the HTA tree.

| Owner | Task | Subtasks | Screen or state to demonstrate |
| --- | --- | --- | --- |
| A | 1. Validate request | 1.1 Open request, 1.2 check location and volume, 1.3 resolve missing details | Request details and validation |
| B | 2. Prioritise request | 2.1 Check site type, 2.2 compare waiting times, 2.3 select a request and record the reason | Queue with text priority labels and elapsed time |
| C | 3. Assign tanker | 3.1 Filter available tankers, 3.2 check capacity and arrival time, 3.3 review and confirm assignment | Fleet list and confirmation |
| D | 4. Monitor delivery | 4.1 Check status, 4.2 inspect delay, 4.3 reassign if required | Delay alert, reassignment and revised arrival time |
| E | 5. Verify delivery | 5.1 Compare delivered and requested litres, 5.2 flag a shortfall or close the request | Receipt and outstanding balance |

**Plan 0** runs 1, 2 and 3 in order, then repeats 4 until delivery is reported.
If no tanker is suitable, keep the request visible as unassigned and retry 3 when availability changes.
At 5, return any outstanding volume to 2 or close a fully served request.
For four members, D can own 4 and 5.

**Recommended figures** include the numbered HTA tree and a static set of wireframes.
Add a decision flow showing reassignment, annotated prototype screens and a before-and-after comparison from testing.
An optional iteration diagram can show how research led to a wireframe, test, revision and retest.

## Suggested evaluation

1. Ask a dispatcher or someone with logistics experience how they currently prioritise requests, if available.
   Label assumptions and distinguish proxy participants from actual operators.
2. Use an iterative user-centred process.
   Test a rough layout before polishing it, then test the clickable prototype and revise it.
3. Review visibility of system status, error prevention, recovery, readable contrast, keyboard navigation where supported and text cues alongside colour.
   Identify anything the prototype cannot demonstrate.
4. Give around five participants the same fictional scenarios, with no hints about which buttons to press.
   The brief sets no participant count.
5. Record independent completion, time, errors, requests for help and comments.
   Retest the most consequential change and show the actual result.

| Example task prompt | Success criterion |
| --- | --- |
| Which unassigned community has waited longest? | Identifies the correct community and elapsed time |
| Arrange a 5,000 L delivery in one trip. | Selects an available vehicle with sufficient capacity and confirms the correct destination |
| The assigned tanker has broken down. Arrange a replacement. | Replaces the tanker, avoids a duplicate assignment and finds the new arrival time |
| Only 3,500 L of the 5,000 L arrived. What remains to be done? | Keeps 1,500 L outstanding and records a follow-up |

| Participant code | Task | Completed without help? | Time | Error or observation | Design change | Retest |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

## Pitch rehearsal

The brief requires one introduction slide, one conclusion slide and strictly one slide per member.
These plans count the introduction and conclusion within the member limit unless the tutor confirms extra slides.
Use one continuous scenario and rehearse to 6 minutes 20 seconds, leaving 40 seconds below the seven-minute maximum.

| Speaker | Four members | Five members |
| --- | --- | --- |
| A | 0:00-1:15 Introduce the outage, dispatcher and competing requests | 0:00-1:00 Introduce the outage, dispatcher and competing requests |
| B | 1:15-3:00 Show how the dispatcher compares requests and assigns a suitable tanker | 1:00-2:10 Explain the prioritisation decision with a cropped queue |
| C | 3:00-4:45 Show how a breakdown triggers reassignment and a new arrival time | 2:10-3:40 Demonstrate assignment and recovery from a breakdown within one slide |
| D | 4:45-6:20 Conclude with a test finding, design change, SDG 6.1 and proposed pilot | 3:40-5:05 Show a real testing observation and the revised interface |
| E | | 5:05-6:20 Conclude with the user benefit, SDG 6.1 and proposed pilot |

The pitch rubric allocates 25% to domain understanding, 25% to justification, 10% to slide design and 40% to delivery.
Use one main visual per speaker, rehearse transitions without reading, and check the final recording for voice clarity, legibility and duration.
