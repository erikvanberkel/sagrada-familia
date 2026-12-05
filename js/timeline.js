/* Sagrada Família — construction timeline data.
 *
 * Every part of the 3D model has a list of [year, progress] keyframes.
 * Progress is linear between keyframes; 0 = not started, 1 = complete.
 * Dates up to SF.TODAY follow the documented history of the building
 * (rounded to what a model this coarse can show). Dates after SF.TODAY
 * are the Construction Board's forecasts and are shown as a projection.
 */
(function () {
  const SF = (window.SF = window.SF || {});

  SF.START = 1882;
  SF.TODAY = 2026.9;
  SF.END = 2034.5;

  SF.eras = [
    { from: 1882, to: 1883.83, name: 'Francisco de Paula del Villar', note: 'first architect, neo-Gothic plan' },
    { from: 1883.83, to: 1926.45, name: 'Antoni Gaudí', note: 'chief architect for 43 years' },
    { from: 1926.45, to: 1936.55, name: 'Domènec Sugrañes', note: 'Gaudí’s assistant' },
    { from: 1936.55, to: 1939.3, name: 'Work halted', note: 'Spanish Civil War' },
    { from: 1939.3, to: 1966, name: 'Francesc de Paula Quintana', note: 'restoration, then the Passion façade' },
    { from: 1966, to: 1983, name: 'Isidre Puig Boada and Lluís Bonet i Garí', note: 'Gaudí’s former collaborators' },
    { from: 1983, to: 1985, name: 'Francesc Cardoner', note: '' },
    { from: 1985, to: 2012, name: 'Jordi Bonet i Armengol', note: 'computer-aided design arrives' },
    { from: 2012, to: 2026.91, name: 'Jordi Faulí', note: 'the central towers' },
    { from: 2026.91, to: 9999, name: 'Projection', note: 'forecast, not yet built' },
  ];

  // hold: true makes playback linger on the event for a moment.
  SF.milestones = [
    {
      year: 1882.21, date: '19 March 1882', title: 'The first stone', hold: true,
      text: 'On open fields outside Barcelona, the cornerstone of an expiatory church is laid. Architect Francisco de Paula del Villar plans a conventional neo-Gothic building and starts with the crypt.',
    },
    {
      year: 1883.84, date: 'November 1883', title: 'Gaudí takes over', hold: true,
      text: 'Villar resigns after a dispute over costs. Antoni Gaudí, 31 years old, inherits the half-dug crypt and begins turning the project into something no one has built before.',
    },
    {
      year: 1889.0, date: '1889', title: 'The crypt is finished',
      text: 'Gaudí completes Villar’s crypt, adding a surrounding moat to bring in daylight. Work moves up to the apse walls above it.',
    },
    {
      year: 1894.0, date: '1894', title: 'Apse done, Nativity façade begins', hold: true,
      text: 'With the apse walls and their pinnacles standing, Gaudí starts the east façade. He builds one whole façade first, so that later generations will see what the church is meant to be and keep going.',
    },
    {
      year: 1899.9, date: '1899', title: 'The Portal of the Rosary',
      text: 'In the cloister beside the Nativity façade, Gaudí finishes one doorway in full detail, roses carved into every surface. It is a sample of the richness he wants for the whole church.',
    },
    {
      year: 1909.6, date: '1909', title: 'A school for the workers’ children',
      text: 'Gaudí builds a small school with an undulating brick roof on the corner of the site, for the children of the builders and the neighbourhood.',
    },
    {
      year: 1911.5, date: '1911', title: 'A façade drawn in a sickbed',
      text: 'Recovering from brucellosis in the Pyrenees, Gaudí sketches the Passion façade: bare, hard and bone-like, the deliberate opposite of the Nativity. It will not be started for 43 years.',
    },
    {
      year: 1914.0, date: '1914', title: 'Nothing but the church',
      text: 'Gaudí gives up all other commissions. He spends his last twelve years on the Sagrada Família alone, eventually living in the workshop on site.',
    },
    {
      year: 1925.92, date: '30 November 1925', title: 'The first bell tower', hold: true,
      text: 'The tower of St Barnabas is completed at 98 m. It is the only tower Gaudí will ever see finished.',
    },
    {
      year: 1926.44, date: '10 June 1926', title: 'Death of Gaudí', hold: true,
      text: 'Struck by a tram three days earlier, Gaudí dies aged 73 and is buried in the crypt. Less than a quarter of the church exists. His assistant Domènec Sugrañes carries on.',
    },
    {
      year: 1930.0, date: '1930', title: 'Four towers on the Nativity façade',
      text: 'The remaining three bell towers are topped with their Venetian-glass pinnacles. For decades this single façade, standing alone, is the Sagrada Família.',
    },
    {
      year: 1936.56, date: 'July 1936', title: 'Fire', hold: true,
      text: 'In the first days of the Civil War the crypt is set alight and Gaudí’s workshop burns. His drawings are lost and his plaster models are smashed. Work stops.',
    },
    {
      year: 1939.4, date: '1939', title: 'Rebuilding from fragments',
      text: 'Francesc Quintana restores the crypt and begins piecing the broken plaster models back together. They become the main guide for everything built since.',
    },
    {
      year: 1954.0, date: '1954', title: 'The Passion façade begins', hold: true,
      text: 'Foundations are laid for the west façade, following a drawing Gaudí made in 1911. Tower cranes replace timber scaffolding.',
    },
    {
      year: 1961.5, date: '1961', title: 'A museum under the church',
      text: 'A museum opens on site, showing the reassembled plaster models. Visitors, and what they pay, slowly become the main source of money for the work.',
    },
    {
      year: 1976.9, date: '1976', title: 'Eight towers',
      text: 'The four bell towers of the Passion façade are completed, reaching up to 112 m. The two façades face each other across an empty space where the nave should be.',
    },
    {
      year: 1982.85, date: '7 November 1982', title: 'A papal visit',
      text: 'Pope John Paul II visits the unfinished church. Behind the two façades there is still no nave, only foundations.',
    },
    {
      year: 1986.0, date: '1986', title: 'The nave rises', hold: true,
      text: 'Foundations for the nave were laid from 1978; now the columns and side walls go up. Sculptor Josep Maria Subirachs starts the stark figures of the Passion façade.',
    },
    {
      year: 2000.9, date: '2000', title: 'The central nave is vaulted',
      text: 'The vaults of the main nave close at 45 m above the floor. Computer modelling and machine-cut stone are now speeding the work up sharply.',
    },
    {
      year: 2005.5, date: 'July 2005', title: 'World Heritage',
      text: 'UNESCO adds the Nativity façade and the crypt, the parts built under Gaudí himself, to the World Heritage list.',
    },
    {
      year: 2010.85, date: '7 November 2010', title: 'Consecration', hold: true,
      text: 'With the interior finally roofed over, Pope Benedict XVI consecrates the church as a basilica. After 128 years it can be used for worship.',
    },
    {
      year: 2016.0, date: '2016', title: 'Six towers at once',
      text: 'Work starts on the central towers. Their panels of stone, tensioned with steel, are assembled off site and lifted into place by crane.',
    },
    {
      year: 2019.43, date: '7 June 2019', title: 'A building permit, at last',
      text: 'Barcelona grants the Sagrada Família a construction licence, 137 years after work began. The original 1885 application to a since-absorbed village council had never been answered.',
    },
    {
      year: 2020.2, date: 'March 2020', title: 'Pandemic', hold: true,
      text: 'COVID-19 closes the site and the visitor income that pays for it. The long-held aim of finishing in 2026 is abandoned.',
    },
    {
      year: 2021.94, date: '8 December 2021', title: 'The star of Mary', hold: true,
      text: 'The tower of the Virgin Mary is completed at 138 m and its twelve-pointed glass star is lit for the first time.',
    },
    {
      year: 2023.87, date: 'November 2023', title: 'The four Evangelists',
      text: 'The towers of Matthew and John join those of Luke and Mark, finished a year earlier. All four stand 135 m tall.',
    },
    {
      year: 2025.83, date: '30 October 2025', title: 'The tallest church in the world', hold: true,
      text: 'The first piece of the cross takes the tower of Jesus Christ past 162.9 m, overtaking Ulm Minster, which had held the record since 1890.',
    },
    {
      year: 2026.14, date: '20 February 2026', title: 'The cross is placed', hold: true,
      text: 'The upper arm of the 17 m cross is set on the tower of Jesus Christ. The basilica reaches its full height of 172.5 m, in the centenary year of Gaudí’s death.',
    },
    {
      year: 2026.9, date: 'Today', title: 'Still not finished', hold: true,
      text: 'Eighteen towers were planned; fourteen stand. What remains is mainly the Glory façade, the main entrance on the south side. Keep playing to see the forecast.',
    },
    {
      year: 2034.4, date: 'around 2034', title: 'Projected completion', hold: true,
      text: 'The Construction Board forecasts the Glory façade and its four towers for the mid-2030s. Its grand stairway would cross a street where homes now stand, and remains disputed.',
    },
  ];

  const pause = (a, b) => [[2020.2, a], [2020.85, b === undefined ? a : b]];

  SF.schedule = [
    { id: 'crypt', label: 'Crypt', keys: [[1882.21, 0], [1889, 1]] },
    { id: 'workshop', label: 'Gaudí’s workshop', minor: true, approx: true, keys: [[1886, 0], [1887, 1]] },
    { id: 'apse', label: 'Apse walls and chapels', keys: [[1889.3, 0], [1894, 1]] },
    { id: 'natFacade', label: 'Nativity façade', keys: [[1894, 0], [1905, 0.62], [1915, 1]] },
    { id: 'cloisterNat', label: 'Cloister beside the Nativity façade', minor: true, approx: true, keys: [[1895, 0], [1900, 1]] },
    { id: 'natT1', label: 'Nativity tower · St Barnabas', keys: [[1898, 0], [1915, 0.45], [1925.92, 1]] },
    { id: 'natT2', label: 'Nativity tower · St Simon', keys: [[1898, 0], [1915, 0.42], [1926.4, 0.8], [1929.6, 1]] },
    { id: 'natT3', label: 'Nativity tower · St Jude Thaddeus', keys: [[1898, 0], [1915, 0.42], [1926.4, 0.78], [1929.8, 1]] },
    { id: 'natT4', label: 'Nativity tower · St Matthias', keys: [[1898, 0], [1915, 0.4], [1926.4, 0.74], [1930, 1]] },
    { id: 'schools', label: 'Sagrada Família Schools', minor: true, keys: [[1908.8, 0], [1909.6, 1]] },
    { id: 'passFacade', label: 'Passion façade', keys: [[1954, 0], [1966, 1]] },
    { id: 'passT1', label: 'Passion tower · St James the Lesser', keys: [[1958, 0], [1976.3, 1]] },
    { id: 'passT2', label: 'Passion tower · St Bartholomew', keys: [[1958, 0], [1976.6, 1]] },
    { id: 'passT3', label: 'Passion tower · St Thomas', keys: [[1958, 0], [1976.8, 1]] },
    { id: 'passT4', label: 'Passion tower · St Philip', keys: [[1958, 0], [1976.9, 1]] },
    { id: 'naveAisles', label: 'Nave: foundations, columns, side walls', keys: [[1978, 0], [1986, 0.18], [1995, 1]] },
    { id: 'cloisterNave', label: 'Cloister along the nave', minor: true, approx: true, keys: [[1988, 0], [1998, 1]] },
    { id: 'passPorch', label: 'Passion façade porch and sculptures', keys: [[1986, 0], [2005, 1]] },
    { id: 'naveVault', label: 'Central nave vaults and roof', keys: [[1993, 0], [2000.9, 1]] },
    { id: 'transept', label: 'Transepts and crossing', keys: [[1995, 0], [2010.6, 1]] },
    { id: 'apseUpper', label: 'Apse vault', keys: [[2002, 0], [2010.6, 1]] },
    { id: 'gloryBase', label: 'Glory façade · lower levels', keys: [[2002, 0], [2020.2, 0.7], [2020.85, 0.7], [2026.5, 1]] },
    { id: 'cloisterPas', label: 'Cloister beside the Passion façade', minor: true, approx: true, keys: [[2003, 0], [2010, 1]] },
    { id: 'sacristy', label: 'West sacristy', keys: [[2012, 0], [2016, 1]] },
    { id: 'passPediment', label: 'Passion façade pediment', keys: [[2013, 0], [2018.5, 1]] },
    { id: 'mary', label: 'Tower of the Virgin Mary', keys: [[2014.5, 0], ...pause(0.72), [2021.94, 1]] },
    { id: 'evLuke', label: 'Evangelist tower · Luke', keys: [[2016, 0], ...pause(0.55), [2022.95, 1]] },
    { id: 'evMark', label: 'Evangelist tower · Mark', keys: [[2016, 0], ...pause(0.55), [2022.95, 1]] },
    { id: 'evMatthew', label: 'Evangelist tower · Matthew', keys: [[2016, 0], ...pause(0.5), [2023.87, 1]] },
    { id: 'evJohn', label: 'Evangelist tower · John', keys: [[2016, 0], ...pause(0.5), [2023.87, 1]] },
    // Heights are documented: 142.5 m in Dec 2024, 162.9 m on 30 Oct 2025, 172.5 m on 20 Feb 2026.
    { id: 'jesus', label: 'Tower of Jesus Christ', keys: [[2016.5, 0], ...pause(0.3), [2024.93, 0.733], [2025.83, 0.915], [2026.14, 1]] },
    { id: 'assumption', label: 'Chapel of the Assumption', keys: [[2021.5, 0], [2027.2, 1]] },
    { id: 'gloryPorch', label: 'Glory façade porch and stairway', planned: true, keys: [[2027, 0], [2033.5, 1]] },
    { id: 'gloryT1', label: 'Glory tower · St Andrew', planned: true, keys: [[2027.5, 0], [2033.6, 1]] },
    { id: 'gloryT2', label: 'Glory tower · St Peter', planned: true, keys: [[2027.5, 0], [2034.2, 1]] },
    { id: 'gloryT3', label: 'Glory tower · St Paul', planned: true, keys: [[2027.5, 0], [2034.4, 1]] },
    { id: 'gloryT4', label: 'Glory tower · St James the Greater', planned: true, keys: [[2027.5, 0], [2033.8, 1]] },
  ];

  // One line about each part, shown when you point at it.
  const bell = 'Hollow and louvred so the sound of its bells can carry over the city.';
  SF.partInfo = {
    crypt: 'Begun in neo-Gothic style by Villar and finished by Gaudí, who is buried here.',
    workshop: 'Gaudí worked here, and slept here in his last months. It burnt in July 1936.',
    apse: 'Seven chapels in a half-circle. The gargoyles are snails, lizards and frogs; the pinnacles are ears of wheat and wild herbs.',
    natFacade: 'Three portals, Hope, Charity and Faith, telling the story of the birth of Christ. The only façade built in Gaudí’s lifetime.',
    cloisterNat: 'Gaudí wrapped the church in a cloister to keep out the noise of the street.',
    natT1: 'The only tower finished while Gaudí was alive.',
    natT2: 'Finished after Gaudí’s death, to his design. ' + bell,
    natT3: 'Finished after Gaudí’s death, to his design. ' + bell,
    natT4: 'Finished after Gaudí’s death, to his design. ' + bell,
    schools: 'A school for the builders’ children. Its rippling brick roof is what makes such thin walls stiff.',
    passFacade: 'Bare and hard on purpose, from a drawing Gaudí made in 1911: the suffering and death of Christ.',
    passT1: bell,
    passT2: bell,
    passT3: bell,
    passT4: bell,
    passPorch: 'Six leaning columns like bones or tree trunks, and angular figures carved by Josep Maria Subirachs.',
    passPediment: 'A colonnade of eighteen bone-shaped columns, completed in 2018.',
    cloisterPas: 'Gaudí wrapped the church in a cloister to keep out the noise of the street.',
    cloisterNave: 'Gaudí wrapped the church in a cloister to keep out the noise of the street.',
    naveAisles: 'Five aisles. Inside, the columns split into branches like a forest; windows are cool colours on the east, warm on the west.',
    naveVault: 'The main vault is 45 m above the floor, pierced by openings that let daylight filter down.',
    transept: 'The crossing rests on four great columns of porphyry and carries the six central towers.',
    apseUpper: 'Closes the apse at 75 m, beneath the tower of the Virgin Mary.',
    gloryBase: 'The future main entrance, facing the sea. It will be the largest of the three façades.',
    sacristy: 'A twelve-sided dome on a corner of the site. A second one is planned.',
    mary: 'Crowned with a twelve-pointed star of glass that is lit at night.',
    evLuke: 'Topped by Luke’s symbol, a winged ox.',
    evMark: 'Topped by Mark’s symbol, a winged lion.',
    evMatthew: 'Topped by Matthew’s symbol, a winged man.',
    evJohn: 'Topped by John’s symbol, an eagle.',
    jesus: 'The tallest church tower in the world. Gaudí kept it just below the height of Montjuïc, so as not to outdo the hill.',
    assumption: 'A chapel on the axis of the church, behind the apse, dedicated to the Assumption of Mary.',
    gloryPorch: 'Gaudí left only a study model: a porch crowned with lantern-like spires. The stairway would bridge the street.',
    gloryT1: 'Planned. ' + bell,
    gloryT2: 'Planned. The Glory towers will be the tallest of the twelve bell towers, up to 120 m.',
    gloryT3: 'Planned. The Glory towers will be the tallest of the twelve bell towers, up to 120 m.',
    gloryT4: 'Planned. ' + bell,
  };

  // Tower cranes: position in building coordinates, mast height, years on site.
  SF.cranes = [
    { x: -41, z: 27, h: 122, jib: 42, from: 1957, to: 1978 },
    { x: 27, z: 22, h: 78, jib: 40, from: 1984, to: 2011 },
    { x: -27, z: 44, h: 70, jib: 36, from: 1990, to: 2010 },
    { x: -36, z: 62, h: 62, jib: 34, from: 2004, to: 2026.9 },
    { x: 27, z: -22, h: 188, jib: 48, from: 2014.5, to: 2026.6 },
    { x: -27, z: 21, h: 164, jib: 44, from: 2016, to: 2025.2 },
    { x: -28, z: -23, h: 150, jib: 40, from: 2015, to: 2023.2 },
    { x: 34, z: 68, h: 138, jib: 46, from: 2027, to: 2034.3 },
  ];

  SF.progressAt = function (keys, year) {
    if (year <= keys[0][0]) return 0;
    for (let i = 1; i < keys.length; i++) {
      if (year <= keys[i][0]) {
        const [y0, p0] = keys[i - 1];
        const [y1, p1] = keys[i];
        return p0 + ((p1 - p0) * (year - y0)) / (y1 - y0);
      }
    }
    return keys[keys.length - 1][1];
  };
})();
