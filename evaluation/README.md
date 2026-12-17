# Evaluation Suite (Scaffold)

This directory will hold automated benchmarks and datasets for evaluating LinguaLearn's upcoming AI modules:

- **Translation Quality**: BLEU / chrF++ benchmarks for English -> Bengali (`eng_Beng`) and English -> Hindi (`eng_Deva`) using IndicTrans2 on STEM and humanities textbook excerpts.
- **Concept & Key-Term Extraction**: Precision/recall against curated educational glossaries using spaCy, Sentence Transformers, and Scikit-learn.
- **Knowledge Graph Construction**: Structural coherence and prerequisite edge accuracy for NetworkX concept graphs.
- **Readability & Bilingual Alignment**: Student comprehension checks across monolingual and bilingual output modes.
