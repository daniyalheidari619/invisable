# Jury questions

Thirty questions the jury may ask, grouped by who is likely to ask, with the short honest answer. Written from the jurors' titles and organisations (incubators, regulator, cybersecurity, space companies, tracker makers).

Who answers: Donatas 1 to 9, Nerijus 15 to 19, Dani the rest. The four most likely to hurt are **2, 4, 15 and 27**.

## Incubators and investors (ESA BIC Lithuania, CERN BIC, business angels)

| # | Question | Answer |
|---|---|---|
| 1 | Who pays, and how much? | Tracker makers as an add-on, or the insurer per verified claim. No price yet; basic tracking costs €14 to €24 a year, so the add-on must be small. |
| 2 | Have you spoken to a customer? | Mentors from Teltonika and RRT this weekend; no fleet or insurer yet. That is step one after the event. |
| 3 | What is your unfair advantage? Detection exists. | We do not sell detection. We sell the answer to "whose fault" and a record a third party can verify. |
| 4 | Why would Teltonika not build this themselves? | They could. A neutral party's record is worth more to an insurer than the tracker maker's own, and we work across brands. |
| 5 | How big is the market? | We do not have a sourced figure. What we can source: an average major cargo theft loss is about €112,000. |
| 6 | What do you need for the next six months? | A pilot with 10 to 20 tracked vehicles, a freedom-to-operate check, and one insurer conversation. |
| 7 | Is there IP? Is someone else's in the way? | GM holds a US patent on crowd reporting of interference (US 12,145,625). Ours is the verdict and the sealed record; an attorney must check before we sell. |
| 8 | Who on the team continues after today? | Answer truthfully with names. The team is a third of the mark. |
| 9 | Where is the deep tech? Is this just an app? | The verdict logic, the signed chained record and the source estimate are the core. It is software; we do not claim new hardware. |

## Regulator (RRT)

| # | Question | Answer |
|---|---|---|
| 10 | Did you transmit on GNSS frequencies to test? | No, never. We used aluminium foil and recorded data. |
| 11 | How do you tell regional interference from a local jammer? | Other devices nearby plus a reference station. Hit far away or station hit: regional. Hit only close by: a jammer nearby. Others fine: this vehicle. |
| 12 | Would this data be useful to us, and in what form? | An interference map in areas of about 1 km and an export for security teams (STIX). We would like your view on the format. |
| 13 | Can you locate a jammer? | Only a rough area: 0.5 to 5 km at best, 15 to 50 km across a border. We do not locate sites. |
| 14 | GDPR: you are tracking drivers. | Areas of about 1 km, shortened device IDs, no routes stored. The employer must inform drivers and do an impact assessment. |

## Cybersecurity (KTU centre, cybersecurity specialists)

| # | Question | Answer |
|---|---|---|
| 15 | Can someone fake a crowd of phones to frame or clear a vehicle? | Reports are signed per device, limited per network, and an area needs two networks. Not solved for good; secure hardware in trackers is the real answer. |
| 16 | Where is the signing key, and what if the server is compromised? | On the server's disk. A compromised server could sign false records; independent timestamping is on the roadmap. |
| 17 | Can a driver delete the bad minutes? | No. Reports are numbered and the server record is chained, so a gap shows. |
| 18 | Why not a blockchain? | A hash chain gives the same tamper evidence for one operator, at no cost. An external timestamp is the next step. |
| 19 | Does spoofing defeat you, not just jamming? | We flag spoofing on two independent signs (jumps, clock errors, GPS and Galileo disagreeing). A careful spoofer that matches both can still pass. |

## Space and engineering (NanoAvionics, Astrolight, Integrated Optics, FTMC, defence and technology experts)

| # | Question | Answer |
|---|---|---|
| 20 | Where exactly is Galileo, EGNOS or Copernicus used? | Galileo: compared against GPS. Copernicus: land cover lowers false alarms in towns. EGNOS: recorded, not used for the verdict at this latitude. |
| 21 | Why not Galileo authentication (OSNMA)? | It takes 44 to 119 seconds, is not on these trackers, and does not stop replayed signals. Planned where hardware supports it. |
| 22 | If mobile data is jammed too, how does the alert leave? | A short message by satellite (Kinéis, 400 MHz, which common jammers do not cover). We transmitted one; reception is not yet confirmed. |
| 23 | Your orbit module: is that a real problem? | Rare. We found one unconsented approach in the data. It is a second use of the same evidence engine, not the product. |
| 24 | What happens in a tunnel or a garage? | On a phone it looks the same as jamming, and the record says "jamming or blocked sky". Trackers report signal detail that separates the two. |
| 25 | Is this dual use? Could it help target someone? | It reports a region for state jamming, never a site, and stores no routes. It says "flagged", never "hostile". |

## Automotive and trackers (Teltonika, OBDeleven)

| # | Question | Answer |
|---|---|---|
| 26 | Our trackers already flag jamming. What do you add? | The flag says "jammed". We say whether the region, a neighbour or this vehicle caused it, and seal it. |
| 27 | Does it run on a tracker today? | No. The demo uses phones and a simulated truck. Reading the tracker's jamming event is the first roadmap step. |
| 28 | Could it read from the vehicle's diagnostic port? | Not built. It is a sensible second source: the car's own speed against GNSS speed exposes spoofing. |

## Everyone

| # | Question | Answer |
|---|---|---|
| 29 | What was built this weekend, and what is simulated? | First code Friday 18:27. Real: aircraft data, phone foil test, certificates. Simulated and labelled: the phone crowd and the truck. |
| 30 | What is the biggest weakness? | Too few witnesses at night on an empty road. Then we say "not enough witnesses", which is still an honest answer. |

## If you do not know

Say "we have not measured that yet; it is in the pilot" and stop. A stated limit costs less than a guess a juror can break.
