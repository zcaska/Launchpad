// Times describe a typical visit. Sources are recurring sections, archives and publications.
export type ReadingSource = [
  slug: string, name: string, url: string, topic: string, description: string, minutes: number,
];

export const LIGHT_BUSINESS: ReadingSource[] = [
  ['finshots', 'Finshots Daily', 'https://finshots.in/archive/', 'Business', 'Indian companies, everyday prices and the stories behind the numbers.', 3],
  ['marketing-examples', 'Marketing Examples', 'https://marketingexamples.com/', 'Marketing', 'Real ads, landing pages and emails, with the clever bits pointed out.', 3],
  ['owid-insights', 'Our World in Data · Data Insights', 'https://ourworldindata.org/latest?type=data-insight', 'Economics', 'A single chart and a short explanation of how the world is changing.', 2],
  ['hustle-briefs', 'The Hustle · News Briefs', 'https://thehustle.co/news', 'Business', 'Short stories about strange products and unexpected business models.', 3],
  ['seth', 'Seth’s Blog', 'https://seths.blog/', 'Marketing', 'Short observations about trust, creative work and how ideas spread.', 2],
  ['sivers', 'Derek Sivers', 'https://sive.rs/blog', 'Behavior', 'Personal essays about making decisions, changing your mind and working for yourself.', 3],
  ['pew', 'Pew Research · Short Reads', 'https://www.pewresearch.org/short-reads/', 'Society', 'Surveys on social media, public opinion and how generations differ.', 4],
  ['imf-chart', 'IMF · Chart of the Week', 'https://www.imf.org/en/blogs/chart-of-the-week', 'Economics', 'Global trade, jobs and prices explained through one chart at a time.', 3],
  ['clear', 'James Clear · 3-2-1', 'https://jamesclear.com/3-2-1', 'Behavior', 'A weekly collection of short ideas and quotes on habits and everyday choices.', 2],
  ['be-hub', 'Behavioral Economics · Concepts', 'https://www.behavioraleconomics.com/resources/mini-encyclopedia-of-be/', 'Psychology', 'Bite-sized explanations of the quirks behind how we shop and decide.', 2],
  ['good-news', 'Good News Network', 'https://www.goodnewsnetwork.org/', 'Society', 'Short reports on people solving problems in their communities.', 3],
  ['goodgoodgood', 'Good Good Good', 'https://www.goodgoodgood.co/goodnews', 'Society', 'Daily stories about small wins in conservation, cities and public life.', 3],
  ['the-news-minute', 'The News Minute', 'https://www.thenewsminute.com/', 'India', 'South Indian news and culture, with reading times beside the headlines.', 3],
  ['product-hunt', 'Product Hunt · Newsletter archive', 'https://www.producthunt.com/newsletters', 'Technology', 'Quick introductions to newly launched apps and the problems they solve.', 3],
];

export const LONG_BUSINESS: ReadingSource[] = [
  ['india-policy', 'Ideas for India', 'https://www.ideasforindia.in/', 'Economics', 'Researchers unpack the evidence on Indian jobs, education and public policy.', 12],
  ['india-forum', 'The India Forum', 'https://www.theindiaforum.in/', 'India', 'Essays on the institutions, history and social changes shaping India.', 15],
  ['lowy', 'The Interpreter', 'https://www.lowyinstitute.org/the-interpreter', 'Geopolitics', 'Regional perspectives on diplomacy and power in the Indo-Pacific.', 8],
  ['brookings', 'Brookings · International Affairs', 'https://www.brookings.edu/topics/international-affairs/', 'Geopolitics', 'Analysis of trade, political alliances and the consequences of foreign policy.', 12],
  ['fandd', 'Finance & Development', 'https://www.imf.org/en/Publications/fandd', 'Economics', 'Magazine features and debates about how economies grow and respond to shocks.', 12],
  ['ben-evans', 'Benedict Evans', 'https://www.ben-evans.com/essays', 'Technology', 'Essays on platform shifts and the business models behind consumer tech.', 12],
  ['paul-graham', 'Paul Graham · Essays', 'https://www.paulgraham.com/articles.html', 'Business', 'A founder’s perspective on startups, ambition and choosing what to work on.', 15],
  ['nieman', 'Nieman Lab', 'https://www.niemanlab.org/', 'Media', 'How newsrooms experiment with technology, audiences and revenue.', 8],
  ['nng', 'Nielsen Norman Group', 'https://www.nngroup.com/articles/', 'Design', 'Research on what people actually do when using apps and websites.', 10],
  ['decision-lab', 'The Decision Lab · Biases', 'https://thedecisionlab.com/biases', 'Psychology', 'Examples, experiments and explanations of the biases behind everyday decisions.', 12],
  ['marginalia', 'Marginalia Review of Books', 'https://www.marginaliareviewofbooks.com/', 'Culture', 'Book reviews and essays connecting history, philosophy and science.', 15],
];
