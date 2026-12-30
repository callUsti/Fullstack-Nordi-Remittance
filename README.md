Diagnosis
The build itself completed successfully: the frontend was compiled to dist/ and the backend was built to Backend-Nordi-remittance/dist/. The failure occurred in the publishing step, where the platform reported "Deployment failed unexpectedly" while copying the build output, so the error is not a compilation problem.

Solution
Retry the deployment, as the publish step error is not tied to a code error in the log.
Check that the output of the build (including Backend-Nordi-remittance/dist/) is not excessively large, since the frontend bundle includes many multi-megabyte images that can make the copy step fail.
Consider compressing or optimizing the large images in Frontend-Nordi-Remittance/apps/website/src assets to reduce the total published size.




Search logs



Deployment started at 15:16:03

Preparing build environment

2m 35s

1

Build 01a2c74e-db64-7733-8aa7-1235f56b06c8 started

2

Source: github.com/callUsti/Fullstack-Nordi-Remittance (branch: master)

3


4

==> Cloning repository

5

Cloning github.com/callUsti/Fullstack-Nordi-Remittance (branch: master)

6

Checked out 377cda7 "refactor: update build scripts and start command in package.json" by callUsti

7

Cloning completed in 13.0s

8

Source ready, build will begin shortly...

9


10

==> Preparing build

11

Node.js: 20

12

Runtime: Node.js

13

Package manager: npm

14

Build command: npm run build:frontend

15

Output directory: none

16

Entry file: server.js

17

Application type: Express

18

Mode: publish

19

Environment: variables loaded from .env

20

Staging source files

21


22

==> Installing dependencies

23

Running "npm install"

24


25

> nordi-remittance-monorepo@1.0.0 prepare

26

> husky || true

27


28

sh: line 1: husky: command not found

29


30

up to date, audited 1 package in 533ms

31


32

found 0 vulnerabilities

33

npm notice

34

npm notice New major version of npm available! 10.8.2 -> 12.2.3

35

npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3

36

npm notice To update run: npm install -g npm@12.2.3

37

npm notice

38

Dependencies installed in 0.7s

39


40

==> Building

41

Running "npm run build:frontend"

42


43

> nordi-remittance-monorepo@1.0.0 build:frontend

44

> npm run install:frontend && npm run build:website && npm run install:backend && npm run build:backend

45


46


47

> nordi-remittance-monorepo@1.0.0 install:frontend

48

> cd Frontend-Nordi-Remittance && pnpm install --prod=false --frozen-lockfile --filter remitwave...

49


50

Scope: 2 of 4 workspace projects

51

Lockfile is up to date, resolution step is skipped

52

. | +1366 ++++++++++++++++++++++++++++

53

Progress: resolved 0, reused 1, downloaded 0, added 0

54

Progress: resolved 0, reused 1236, downloaded 0, added 26

55

Progress: resolved 0, reused 1236, downloaded 0, added 50

56

Progress: resolved 0, reused 1236, downloaded 0, added 69

57

Progress: resolved 0, reused 1236, downloaded 0, added 112

58

Progress: resolved 0, reused 1236, downloaded 0, added 153

59

Progress: resolved 0, reused 1236, downloaded 0, added 188

60

Progress: resolved 0, reused 1236, downloaded 0, added 345

61

Progress: resolved 0, reused 1236, downloaded 0, added 430

62

Progress: resolved 0, reused 1236, downloaded 0, added 607

63

Progress: resolved 0, reused 1236, downloaded 0, added 812

64

Progress: resolved 0, reused 1236, downloaded 0, added 1028

65

Progress: resolved 0, reused 1236, downloaded 0, added 1105

66

Progress: resolved 0, reused 1236, downloaded 0, added 1136

67

Progress: resolved 0, reused 1236, downloaded 0, added 1279

68

Progress: resolved 0, reused 1236, downloaded 0, added 1366, done

69

Done in 16.3s using pnpm v10.11.0

70


71

> nordi-remittance-monorepo@1.0.0 build:website

72

> cd Frontend-Nordi-Remittance && pnpm --filter remitwave build

73


74


75

> remitwave@1.0.0 build /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website

76

> vite build

77


78

vite v5.4.21 building for production...

79

transforming...

80

../../node_modules/zod/v4/core/util.js (400:0): A comment

81


82

"// Wrapped in a `@__PURE__` IIFE: esbuild never tree-shakes a top-level initializer that contains a member access on `Number`, so the bare object literal survived into every bundle."

83


84

in "../../node_modules/zod/v4/core/util.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.

85

../../node_modules/zod/v4/core/regexes.js (74:0): A comment

86


87

"/** Anchors a pattern source. The interpolation lives here rather than at the call site because

88

* esbuild will not drop a `@__PURE__` call whose own argument interpolates a variable, but it

89

* will drop `anchor(dateSource)`. Keeping it inline pinned `date` into every bundle. */"

90


91

in "../../node_modules/zod/v4/core/regexes.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.

92

✓ 3891 modules transformed.

93

rendering chunks...

94

[plugin:vite:reporter] [plugin vite:reporter]

95

(!) /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website/src/core/socket/socket.client.ts is dynamically imported by /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website/src/core/auth/session.manager.ts but also statically imported by /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website/src/components/support/AdminFloatingLiveChat.tsx, /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website/src/components/support/CustomerPublicFloatingChat.tsx, /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website/src/components/support/MessagesWorkspace.tsx, /home/u273958053/domains/quadiancapital.com/hbuilds/source/repository/Frontend-Nordi-Remittance/apps/website/src/hooks/useAdminCustomerCall.ts, dynamic import will not move module into another chunk.

96


97

computing gzip size...

98

dist/index.html 2.27 kB │ gzip: 0.99 kB

99

dist/assets/credit-card_7381252-BHl49RI1.png 7.84 kB

100

dist/assets/sideBar3-DVisXf4f.jpeg 10.38 kB

101

dist/assets/payment-method_2606894-DAGLrIfM.png 14.32 kB

102

dist/assets/crisis_9196752-DyYCnm6l.png 17.11 kB

103

dist/assets/confirmed-DcG3bc5l.png 20.98 kB

104

dist/assets/investment-approach_17642404-DKtknnQu.png 22.53 kB

105

dist/assets/debitcard-JotTvhtO.jpg 25.44 kB

106

dist/assets/delivery_18359226-C_PgexGe.png 27.18 kB

107

dist/assets/statistics_14664444-BkHgr_c1.png 33.71 kB

108

dist/assets/money-bag_18209521-DRr4KQXo.png 36.02 kB

109

dist/assets/dial-pad_7045408-BLGo9W_Z.png 39.18 kB

110

dist/assets/money_568249-DkuBCJqf.png 44.35 kB

111

dist/assets/money_11501292-Bm8vxKQt.png 46.03 kB

112

dist/assets/exchange_753938-CM3J6ZA2.png 46.48 kB

113

dist/assets/sideBar2-C5rrbMXZ.jpeg 48.95 kB

114

dist/assets/shopping_14998003-BBkz59ui.png 60.78 kB

115

dist/assets/bg-B2yVLmjC.jpg 64.00 kB

116

dist/assets/online_14997508-BRQ2tEof.png 68.80 kB

117

dist/assets/coins_11696985-DOaeJTvy.png 73.76 kB

118

dist/assets/app_frame-BW7N_n18.png 77.23 kB

119

dist/assets/3d-leaf_10490230-KWk67XCp.png 78.13 kB

120

dist/assets/Nordea-Bank-Logo-FgjdKwJN.png 85.48 kB

121

dist/assets/card1-removebg-preview-CSmkj0sq.png 106.57 kB

122

dist/assets/adminImg-ByyRLG8q.jpg 112.84 kB

123

dist/assets/frames-wCFIW5HX.png 117.86 kB

124

dist/assets/phone-B17y5QYO.png 123.00 kB

125

dist/assets/cluster-BiNZT7uJ.png 138.32 kB

126

dist/assets/card2-removebg-preview-C68z18vD.png 148.66 kB

127

dist/assets/sideBar1-qztSaDSp.jpeg 164.66 kB

128

dist/assets/pexels-tima-miroshnichenko-5380610-smpCYPaw.jpg 430.33 kB

129

dist/assets/bg1-cEfklcLV.jpg 551.85 kB

130

dist/assets/rb_2149108795-BC6KpxUR.png 980.88 kB

131

dist/assets/sub1-C7TaNgY5.png 1,064.91 kB

132

dist/assets/pexels-karolina-grabowska-8528852-Cb8y0-DC.jpg 1,069.58 kB

133

dist/assets/pexels-freestockpro-12969339-Df-pPcht.jpg 1,070.92 kB

134

dist/assets/pexels-rdne-7821935-DVad16jG.jpg 1,119.23 kB

135

dist/assets/pexels-tinchflicks-29112733-BhYciXBI.jpg 1,188.15 kB

136

dist/assets/sub2-B243n0AK.png 1,292.68 kB

137

dist/assets/rb_2149108794-BkRhSO7q.png 1,345.61 kB

138

dist/assets/pexels-kozymeii-kong-311910-950745-hq2DbbEv.jpg 1,356.85 kB

139

dist/assets/pexels-lubomir-satko-14868412-12437056-D9eChBGa.jpg 1,581.32 kB

140

dist/assets/pexels-august-de-richelieu-4262010-DrqIzlR7.jpg 1,700.07 kB

141

dist/assets/pexels-nc-farm-bureau-mark-2253595-D0BBr_W8.jpg 1,717.27 kB

142

dist/assets/pexels-mikael-blomkvist-6476186-Dd_wttN9.jpg 1,848.43 kB

143

dist/assets/pexels-pixabay-210538-0plvEFIu.jpg 1,861.93 kB

144

dist/assets/pexels-pixabay-264512-IeoMFkte.jpg 1,878.58 kB

145

dist/assets/pexels-rdne-5922325-x6TM6i60.jpg 1,897.13 kB

146

dist/assets/pexels-artempodrez-5716052-CTmGbqHu.jpg 2,006.96 kB

147

dist/assets/pexels-maria-geller-801267-2127017-BGYNinHb.jpg 2,062.74 kB

148

dist/assets/pexels-shkrabaanthony-5816283-CS0vBAyc.jpg 2,141.42 kB

149

dist/assets/pexels-artempodrez-5716001-BVMewa84.jpg 2,503.64 kB

150

dist/assets/pexels-mikhail-nilov-8872162-D7kCewZ9.jpg 2,550.59 kB

151

dist/assets/pexels-divinetechygirl-1181316-C_CdkYlc.jpg 3,536.42 kB

152

dist/assets/pexels-edmond-dantes-4347368-lSAmKVUB.jpg 4,181.66 kB

153

dist/assets/pexels-sora-shimazaki-5668886-B6TtYoNM.jpg 4,215.44 kB

154

dist/assets/index-ZkHIIdsm.css 234.91 kB │ gzip: 32.61 kB

155

dist/assets/minus-qBfRCx18.js 0.29 kB │ gzip: 0.24 kB

156

dist/assets/message-square-BPNNIlMJ.js 0.35 kB │ gzip: 0.28 kB

157

dist/assets/rotate-cw-D0zSzNXb.js 0.37 kB │ gzip: 0.29 kB

158

dist/assets/heart-CDaCik-t.js 0.42 kB │ gzip: 0.32 kB

159

dist/assets/arrow-left-right-9y6K77QZ.js 0.42 kB │ gzip: 0.30 kB

160

dist/assets/circle-alert-wc-laOoF.js 0.42 kB │ gzip: 0.29 kB

161

dist/assets/upload-4MUnZTDG.js 0.43 kB │ gzip: 0.32 kB

162

dist/assets/lightbulb-DQM-d2xM.js 0.46 kB │ gzip: 0.33 kB

163

dist/assets/badge-check-Bof4ghFU.js 0.49 kB │ gzip: 0.32 kB

164

dist/assets/graduation-cap-D_07Odt5.js 0.51 kB │ gzip: 0.35 kB

165

dist/assets/stethoscope-ClUjw0Xi.js 0.52 kB │ gzip: 0.34 kB

166

dist/assets/hospital-Co1RvW7Z.js 0.58 kB │ gzip: 0.35 kB

167

dist/assets/landmark-Uxwasedv.js 0.58 kB │ gzip: 0.34 kB

168

dist/assets/scan-face-nh3vU5wW.js 0.59 kB │ gzip: 0.36 kB

169

dist/assets/clerkSync.helper-DyFDi3pb.js 0.70 kB │ gzip: 0.42 kB

170

dist/assets/target-Cwtyf5lc.js 0.80 kB │ gzip: 0.40 kB

171

dist/assets/file-check-DriU9zaC.js 0.80 kB │ gzip: 0.40 kB

172

dist/assets/monitor-DoqytUkt.js 0.81 kB │ gzip: 0.43 kB

173

dist/assets/store-CY6FVVgE.js 0.82 kB │ gzip: 0.41 kB

174

dist/assets/truck-CjS8RDo6.js 1.01 kB │ gzip: 0.46 kB

175

dist/assets/layers-DzTUbW4J.js 1.09 kB │ gzip: 0.52 kB

176

dist/assets/mail-Cp0KY80o.js 1.50 kB │ gzip: 0.64 kB

177

dist/assets/Banks-CJrmSImn.js 3.62 kB │ gzip: 1.66 kB

178

dist/assets/useAuth-kcKCrfqi.js 6.19 kB │ gzip: 1.68 kB

179

dist/assets/trophy-0PhpagA_.js 6.44 kB │ gzip: 1.81 kB

180

dist/assets/Avatar-W3_oEHON.js 6.56 kB │ gzip: 2.53 kB

181

dist/assets/useAdmin-DS5zaQa8.js 6.81 kB │ gzip: 1.49 kB

182

dist/assets/TransferHistory-CyZxH6Nk.js 8.38 kB │ gzip: 2.17 kB

183

dist/assets/zap-D3nkAQzD.js 8.76 kB │ gzip: 2.09 kB

184

dist/assets/AdminLogin-DnJ5bRMn.js 10.39 kB │ gzip: 3.85 kB

185

dist/assets/PrivateBankingPage-CNbgdiKB.js 56.85 kB │ gzip: 11.53 kB

186

dist/assets/ExportAuth-BRi8BRbc.js 58.57 kB │ gzip: 16.06 kB

187

dist/assets/ContactPage-Bwl2weU-.js 58.95 kB │ gzip: 13.11 kB

188

dist/assets/BusinessPage-DY0koHm6.js 60.05 kB │ gzip: 12.63 kB

189

dist/assets/WaysToBankPage-BBnzfA0k.js 63.94 kB │ gzip: 13.32 kB

190

dist/assets/CorporatePage-BIg_uYrg.js 66.59 kB │ gzip: 13.43 kB

191

dist/assets/PersonalPage-Cuo3VtLA.js 79.58 kB │ gzip: 15.99 kB

192

dist/assets/auth.validators-BbguOeWZ.js 148.56 kB │ gzip: 44.49 kB

193

dist/assets/Landing.routes-BogcKQ1E.js 154.81 kB │ gzip: 36.60 kB

194

dist/assets/SessionExpiredModal-bkRez7B2.js 536.69 kB │ gzip: 141.65 kB

195

dist/assets/AdminMainLayout-X4nyJue1.js 697.61 kB │ gzip: 151.84 kB

196

dist/assets/index-BKRJGbw1.js 704.54 kB │ gzip: 212.96 kB

197

dist/assets/UserMainLayout-DFxafJIv.js 847.56 kB │ gzip: 180.70 kB

198


199

(!) Some chunks are larger than 500 kB after minification. Consider:

200

- Using dynamic import() to code-split the application

201

- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks

202

- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.

203

✓ built in 11.50s

204


205

> nordi-remittance-monorepo@1.0.0 install:backend

206

> cd Backend-Nordi-remittance && npm ci --include=dev --legacy-peer-deps

207


208

npm warn deprecated rimraf@2.7.1: Rimraf versions prior to v4 are no longer supported

209

npm warn deprecated q@1.5.1: You or someone you depend on is using Q, the JavaScript Promise library that gave JavaScript developers strong feelings about promises. They can almost certainly migrate to the native JavaScript promise now. Thank you literally everyone for joining me in this bet against the odds. Be excellent to each other.

210

npm warn deprecated

211

npm warn deprecated (For a CapTP with native promises, see @endo/eventual-send and @endo/captp)

212

npm warn deprecated lodash.get@4.4.2: This package is deprecated. Use the optional chaining (?.) operator instead.

213

npm warn deprecated lodash.isequal@4.5.0: This package is deprecated. Use require('node:util').isDeepStrictEqual instead.

214

npm warn deprecated inflight@1.0.6: This module is not supported, and leaks memory. Do not use it. Check out lru-cache if you want a good and tested way to coalesce async requests by a key value, which is much more comprehensive and powerful.

215

npm warn deprecated glob@7.2.3: Old versions of glob are not supported, and contain widely publicized security vulnerabilities, which have been fixed in the current version. Please update. Support for old versions may be purchased (at exorbitant rates) by contacting i@izs.me

216

npm warn deprecated fstream@1.0.12: This package is no longer supported.

217

npm warn deprecated puppeteer@22.15.0: < 24.15.0 is no longer supported

218

npm warn deprecated uuid@8.3.2: uuid@10 and below is no longer supported. For ESM codebases, update to uuid@latest. For CommonJS codebases, use uuid@11 (but be aware this version will likely be deprecated in 2028).

219


220

added 840 packages, and audited 841 packages in 2m

221


222

150 packages are looking for funding

223

run `npm fund` for details

224


225

74 vulnerabilities (1 low, 31 moderate, 34 high, 8 critical)

226


227

To address issues that do not require attention, run:

228

npm audit fix

229


230

To address all issues (including breaking changes), run:

231

npm audit fix --force

232


233

Run `npm audit` for details.

234


235

> nordi-remittance-monorepo@1.0.0 build:backend

236

> cd Backend-Nordi-remittance && npm run build

237


238


239

> nordi-remittance-backend@1.0.0 build

240

> tsx ./scripts/build.ts

241


242

🧹 Removing previous build artifacts...

243

🔨 Compiling TypeScript (tsconfig.prod.json)...

244

📦 Moving temp → dist...

245

📄 Copying runtime assets into dist/...

246

✓ core/mail/template

247

✓ core/pdf/template

248

✓ core/data

249

✅ Build complete → dist/

250

Build completed in 2m 59s

251


252

==> Publishing

253

Copying build output to version 01a2c74e-db64-7733-8aa7-1235f56b06c8

254

ERROR: Deployment failed unexpectedly

255

Build failed after 3m 35s

