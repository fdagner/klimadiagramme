// Dummy data for precipitation per month and temperatures
let precipitationData = [
    110, 180, 120, 60, 10, 10, 10, 10, 60, 110, 130, 120,
];
let temperatureData = [-10, -5, -2, 4, 10, 15, 16, 15, 10, 5, 0, -5];

// Current diagram mode: "bar" = stacked bars + line, "area" = Walter/Lieth areas
let chartMode = "bar";

// Visibility / display state controlled by the UI switches
const chartState = {
    showTitle: true,
    showSubtitle: true,
    showPrecipitation: true,
    showTemperature: true,
    backgroundColor: "#ffffff",
};

const TEMP_COLOR = "#BE4B48";
const PRECIP_COLOR = "#00B0F0";
const PRECIP_REST_COLOR = "#40699C";
const GRID_COLOR = "#e8e8e8";

const TEMP_SERIES = "Temperatur (°C)";
const PRECIP_BASE_SERIES = "Niederschläge 0–100 mm";
const PRECIP_REST_SERIES = "Niederschläge >100 mm";
const PRECIP_AREA_SERIES = "Niederschläge (mm)";

const MONTH_LABELS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const AREA_SAMPLES_PER_SEGMENT = 20;
const SVG_NS = "http://www.w3.org/2000/svg";

let myChart = null;
let renderQueue = Promise.resolve();
let lastAreaGeometry = null;
let chartObserver = null;
let overlayReapplyFrame = null;

function toSafeNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function getDataSnapshot() {
    const temperatures = temperatureData.map(toSafeNumber);
    const precipitation = precipitationData.map(toSafeNumber);

    return {
        temperatures,
        precipitation,
        tempMapped: temperatures.map((value) => value * 2),
        precipLimited: precipitation.map((value) => Math.min(value, 100)),
        precipRest: precipitation.map((value) => Math.max(0, value - 100) / 10),
    };
}

function updateSummary() {
    const { temperatures, precipitation } = getDataSnapshot();
    const temperatureAverage = calculateAverage(temperatures);
    const precipitationSum = calculateSum(precipitation);

    roundedAverage = parseFloat(temperatureAverage.toFixed(1));
    roundedPrecipitation = precipitationSum.toFixed(0);
}

function getSubtitleText() {
    // Use non-breaking spaces: SVG text collapses regular consecutive spaces,
    // which would remove the visual gaps between the three subtitle values.
    const gap = "\u00A0\u00A0\u00A0\u00A0";
    return `T: ${roundedAverage}° C${gap}N: ${roundedPrecipitation} mm${gap}${hoeheData} m. ü. NN`;
}

function getAxisScale(temperatures, precipitation) {
    const min =
        -20 + Math.ceil(Math.min(-10, ...temperatures) / 10) * 2 * 10;
    const rawMax =
        100 + Math.ceil(Math.max(600, ...precipitation) / 100) * 10;

    // ApexCharts only produces evenly spaced ticks. Chart.js always used a
    // step size of 20, so if the old maximum does not fit that grid, round it
    // up to the next multiple of 20.
    let max = rawMax;
    if ((max - min) % 20 !== 0) {
        max = min + Math.ceil((max - min) / 20) * 20;
    }

    return {
        min,
        max,
        tickAmount: Math.max(1, Math.round((max - min) / 20)),
    };
}

function formatTemperatureTick(value) {
    if (value < 81) {
        return value / 2 + "° C";
    }
    return "";
}

function formatPrecipitationTick(value) {
    if (value > 100) {
        return 100 + (value - 100) * 10 + " mm";
    }
    if (value < 0) {
        return "";
    }
    return value + " mm";
}

function getExportBaseName() {
    const rawName = (ortData || "klimadiagramm").toString().trim().toLowerCase();
    const cleaned = rawName
        .replace(/[^\wäöüß\s-]/g, "")
        .replace(/\s+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "");

    return cleaned || "klimadiagramm";
}

function getTitleOptions() {
    return {
        text: chartState.showTitle ? ortData || "" : "",
        align: "center",
        margin: 10,
        offsetX: 0,
        offsetY: 5,
        floating: false,
        style: {
            fontSize: "20px",
            fontWeight: 700,
            fontFamily: "Arial, sans-serif",
            color: "#666666",
        },
    };
}

function getSubtitleOptions() {
    return {
        text: chartState.showSubtitle ? getSubtitleText() : "",
        align: "center",
        margin: 8,
        offsetX: 0,
        offsetY: chartState.showTitle ? 35 : 10,
        floating: false,
        style: {
            fontSize: "16px",
            fontWeight: 400,
            fontFamily: "Arial, sans-serif",
            color: "gray",
        },
    };
}

function getChartLayout() {
    const showTemperature = chartState.showTemperature;
    const showPrecipitation = chartState.showPrecipitation;

    if (showTemperature && showPrecipitation) {
        return {
            padding: { top: -14, right: -25, bottom: 19, left: -10 },
            temperatureLabelOffsetX: -14,
            precipitationLabelOffsetX: -28,
        };
    }

    if (showTemperature) {
        return {
            padding: { top: -14, right: 0, bottom: 19, left: 0 },
            temperatureLabelOffsetX: -8,
            precipitationLabelOffsetX: 0,
        };
    }

    if (showPrecipitation) {
        return {
            padding: { top: -14, right: 0, bottom: 19, left: 8 },
            temperatureLabelOffsetX: 0,
            precipitationLabelOffsetX: -4,
        };
    }

    return {
        padding: { top: -30, right: 10, bottom: 19, left: 10 },
        temperatureLabelOffsetX: 0,
        precipitationLabelOffsetX: 0,
    };
}

function getChartOptionsBase() {
    const exportBaseName = getExportBaseName();
    const layout = getChartLayout();

    return {
        chart: {
            type: "line",
            width: 350,
            height: 500,
            background: chartState.backgroundColor,
            animations: {
                enabled: false,
            },
            toolbar: {
                show: true,
                offsetX: -4,
                offsetY: 4,
                tools: {
                    download: true,
                    selection: false,
                    zoom: false,
                    zoomin: false,
                    zoomout: false,
                    pan: false,
                    reset: false,
                    customIcons: [],
                },
                export: {
                    svg: {
                        filename: exportBaseName,
                    },
                    png: {
                        filename: exportBaseName,
                    },
                },
            },
            fontFamily: "Arial, sans-serif",
            dropShadow: {
                enabled: false,
            },
            parentHeightOffset: 0,
            stacked: false,
        },
        title: getTitleOptions(),
        subtitle: getSubtitleOptions(),
        legend: {
            show: false,
        },
        dataLabels: {
            enabled: false,
        },
        tooltip: {
            enabled: false,
        },
        markers: {
            size: 0,
            strokeWidth: 0,
            hover: {
                size: 0,
            },
        },
        grid: {
            show: true,
            borderColor: GRID_COLOR,
            strokeDashArray: 0,
            padding: layout.padding,
            xaxis: {
                lines: {
                    show: true,
                },
            },
            yaxis: {
                lines: {
                    show: true,
                },
            },
        },
        fill: {
            type: "solid",
            opacity: [1, 1, 1],
        },
    };
}

function makeTemperatureYAxis(scale) {
    return {
        seriesName: TEMP_SERIES,
        opposite: false,
        min: scale.min,
        max: scale.max,
        tickAmount: scale.tickAmount,
        forceNiceScale: false,
        decimalsInFloat: 0,
        labels: {
            offsetX: getChartLayout().temperatureLabelOffsetX,
            formatter: formatTemperatureTick,
            style: {
                colors: TEMP_COLOR,
                fontSize: "14px",
                fontFamily: "Arial, sans-serif",
                fontWeight: 400,
            },
        },
        axisBorder: {
            show: false,
        },
        axisTicks: {
            show: false,
        },
        title: {
            text: "",
        },
        crosshairs: {
            show: false,
        },
    };
}

function makePrecipitationYAxis(scale, seriesNames) {
    return {
        seriesName: seriesNames,
        opposite: true,
        min: scale.min,
        max: scale.max,
        tickAmount: scale.tickAmount,
        forceNiceScale: false,
        decimalsInFloat: 0,
        labels: {
            offsetX: getChartLayout().precipitationLabelOffsetX,
            formatter: formatPrecipitationTick,
            style: {
                colors: PRECIP_COLOR,
                fontSize: "14px",
                fontFamily: "Arial, sans-serif",
                fontWeight: 400,
            },
        },
        axisBorder: {
            show: false,
        },
        axisTicks: {
            show: false,
        },
        title: {
            text: "",
        },
        crosshairs: {
            show: false,
        },
    };
}

function makeHiddenYAxis(scale) {
    return {
        min: scale.min,
        max: scale.max,
        tickAmount: scale.tickAmount,
        forceNiceScale: false,
        labels: {
            show: false,
        },
        axisBorder: {
            show: false,
        },
        axisTicks: {
            show: false,
        },
        crosshairs: {
            show: false,
        },
    };
}

function getXAxisStyle() {
    return {
        colors: "#666666",
        fontSize: "14px",
        fontFamily: "Arial, sans-serif",
        fontWeight: 400,
    };
}

function buildBarOptions() {
    const data = getDataSnapshot();
    const scale = getAxisScale(data.temperatures, data.precipitation);
    const showTemperature = chartState.showTemperature;
    const showPrecipitation = chartState.showPrecipitation;

    const series = [];
    const colors = [];
    const strokeWidths = [];

    if (showTemperature) {
        series.push({
            name: TEMP_SERIES,
            type: "line",
            data: data.tempMapped,
        });
        colors.push(TEMP_COLOR);
        // The red temperature curve is drawn as a custom SVG path so that it
        // can run all the way to the left and right plot borders.
        strokeWidths.push(0);
    }

    if (showPrecipitation) {
        series.push({
            name: PRECIP_BASE_SERIES,
            type: "column",
            data: data.precipLimited,
        });
        series.push({
            name: PRECIP_REST_SERIES,
            type: "column",
            data: data.precipRest,
        });
        colors.push(PRECIP_COLOR, PRECIP_REST_COLOR);
        strokeWidths.push(0, 0);
    }

    const hasVisibleSeries = series.length > 0;

    if (!hasVisibleSeries) {
        series.push({
            name: TEMP_SERIES,
            type: "line",
            data: data.tempMapped.map(() => null),
        });
        colors.push("transparent");
        strokeWidths.push(0);
    }

    const yaxis = [];
    if (showTemperature) {
        yaxis.push(makeTemperatureYAxis(scale));
    }
    if (showPrecipitation) {
        yaxis.push(
            makePrecipitationYAxis(scale, [
                PRECIP_BASE_SERIES,
                PRECIP_REST_SERIES,
            ])
        );
    }
    if (yaxis.length === 0) {
        yaxis.push(makeHiddenYAxis(scale));
    }

    const base = getChartOptionsBase();

    return {
        ...base,
        series,
        colors,
        chart: {
            ...base.chart,
            stacked: hasVisibleSeries,
            stackOnlyBar: true,
        },
        stroke: {
            width: strokeWidths,
            curve: "smooth",
            lineCap: "round",
            lineJoin: "round",
        },
        plotOptions: {
            bar: {
                horizontal: false,
                columnWidth: "72%",
                borderRadius: 0,
                borderRadiusApplication: "end",
                borderRadiusWhenStacked: "last",
            },
        },
        xaxis: {
            categories: MONTH_LABELS,
            axisBorder: {
                show: false,
            },
            axisTicks: {
                show: false,
            },
            labels: {
                style: getXAxisStyle(),
            },
            tooltip: {
                enabled: false,
            },
        },
        yaxis,
    };
}

function lerp(start, end, fraction) {
    return start + (end - start) * fraction;
}

// Builds the same cubic Bezier control points Chart.js uses for tension 0.4.
function computeSplineSegments(values, tension) {
    const points = values.map((value, index) => ({ x: index, y: value }));
    const pointCount = points.length;
    const previousControls = new Array(pointCount);
    const nextControls = new Array(pointCount);

    for (let index = 0; index < pointCount; index++) {
        const previous = points[Math.max(0, index - 1)];
        const current = points[index];
        const next = points[Math.min(pointCount - 1, index + 1)];

        const previousDx = current.x - previous.x;
        const previousDy = current.y - previous.y;
        const nextDx = next.x - current.x;
        const nextDy = next.y - current.y;

        const previousDistance = Math.sqrt(
            previousDx * previousDx + previousDy * previousDy
        );
        const nextDistance = Math.sqrt(nextDx * nextDx + nextDy * nextDy);
        const totalDistance = previousDistance + nextDistance;

        let previousRatio = totalDistance
            ? previousDistance / totalDistance
            : 0;
        let nextRatio = totalDistance ? nextDistance / totalDistance : 0;
        if (Number.isNaN(previousRatio)) previousRatio = 0;
        if (Number.isNaN(nextRatio)) nextRatio = 0;

        const previousFactor = tension * previousRatio;
        const nextFactor = tension * nextRatio;

        previousControls[index] = {
            x: current.x - previousFactor * (next.x - previous.x),
            y: current.y - previousFactor * (next.y - previous.y),
        };
        nextControls[index] = {
            x: current.x + nextFactor * (next.x - previous.x),
            y: current.y + nextFactor * (next.y - previous.y),
        };
    }

    const segments = [];
    for (let index = 0; index < pointCount - 1; index++) {
        segments.push({
            p0: points[index],
            cp1: nextControls[index],
            cp2: previousControls[index + 1],
            p1: points[index + 1],
        });
    }

    return segments;
}

function pointOnCubicBezier(segment, t) {
    const inverse = 1 - t;
    const inverseSquared = inverse * inverse;
    const tSquared = t * t;

    return {
        x:
            inverseSquared * inverse * segment.p0.x +
            3 * inverseSquared * t * segment.cp1.x +
            3 * inverse * tSquared * segment.cp2.x +
            tSquared * t * segment.p1.x,
        y:
            inverseSquared * inverse * segment.p0.y +
            3 * inverseSquared * t * segment.cp1.y +
            3 * inverse * tSquared * segment.cp2.y +
            tSquared * t * segment.p1.y,
    };
}

function buildBandRuns(samples, upperKey, lowerKey) {
    const differences = samples.map(
        (sample) => sample[upperKey] - sample[lowerKey]
    );
    const epsilon = 1e-9;
    const runs = [];
    let index = 0;

    while (index < samples.length) {
        while (index < samples.length && differences[index] <= epsilon) {
            index++;
        }
        if (index >= samples.length) break;

        const startIndex = index;
        let startPoint = null;

        if (startIndex > 0 && differences[startIndex - 1] <= epsilon) {
            const before = samples[startIndex - 1];
            const after = samples[startIndex];
            const fraction =
                differences[startIndex - 1] /
                (differences[startIndex - 1] - differences[startIndex]);

            startPoint = {
                x: lerp(before.x, after.x, fraction),
                y: lerp(before[lowerKey], after[lowerKey], fraction),
            };
        }

        let endIndex = startIndex;
        while (
            endIndex < samples.length &&
            differences[endIndex] > epsilon
        ) {
            endIndex++;
        }

        let endPoint = null;
        if (endIndex < samples.length && differences[endIndex] <= epsilon) {
            const before = samples[endIndex - 1];
            const after = samples[endIndex];
            const fraction =
                differences[endIndex - 1] /
                (differences[endIndex - 1] - differences[endIndex]);

            endPoint = {
                x: lerp(before.x, after.x, fraction),
                y: lerp(before[lowerKey], after[lowerKey], fraction),
            };
        }

        const upperPoints = [];
        const lowerPoints = [];

        if (startPoint) {
            upperPoints.push(startPoint);
            lowerPoints.push(startPoint);
        }

        for (let sampleIndex = startIndex; sampleIndex < endIndex; sampleIndex++) {
            const sample = samples[sampleIndex];
            upperPoints.push({ x: sample.x, y: sample[upperKey] });
            lowerPoints.push({ x: sample.x, y: sample[lowerKey] });
        }

        if (endPoint) {
            upperPoints.push(endPoint);
            lowerPoints.push(endPoint);
        }

        runs.push(upperPoints.concat(lowerPoints.reverse()));
        index = endIndex;
    }

    return runs;
}

function buildAreaGeometry(temperatures, precipitation) {
    const tempValues = temperatures.map((value) => value * 2);
    const precipitationBase = precipitation.map((value) => Math.min(value, 100));
    const precipitationRest = precipitation.map(
        (value) => Math.max(0, value - 100) / 10
    );

    const segments = computeSplineSegments(tempValues, 0.4);
    const samples = [];

    const appendSample = (x, tempValue) => {
        const segmentIndex = Math.min(
            segments.length - 1,
            Math.max(0, Math.floor(x + 1e-9))
        );
        const fraction = Math.min(1, Math.max(0, x - segmentIndex));
        const basedPrecipitation = lerp(
            precipitationBase[segmentIndex],
            precipitationBase[segmentIndex + 1],
            fraction
        );
        const restPrecipitation = lerp(
            precipitationRest[segmentIndex],
            precipitationRest[segmentIndex + 1],
            fraction
        );

        samples.push({
            x,
            T: tempValue,
            P: basedPrecipitation,
            R: restPrecipitation,
            Ptot: basedPrecipitation + restPrecipitation,
        });
    };

    for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
        const segment = segments[segmentIndex];
        for (let step = 0; step < AREA_SAMPLES_PER_SEGMENT; step++) {
            const t = step / AREA_SAMPLES_PER_SEGMENT;
            const point = pointOnCubicBezier(segment, t);
            appendSample(point.x, point.y);
        }
    }

    const lastSegment = segments[segments.length - 1];
    const lastPoint = pointOnCubicBezier(lastSegment, 1);
    appendSample(lastPoint.x, lastPoint.y);

    return {
        samples,
        tempPoints: samples.map((sample) => [sample.x, sample.T]),
        precipPoints: samples.map((sample) => [sample.x, sample.Ptot]),
        blueRuns: buildBandRuns(samples, "P", "T"),
        yellowRuns: buildBandRuns(samples, "T", "P"),
        darkRuns: buildBandRuns(samples, "Ptot", "P"),
    };
}

function buildAreaOptions() {
    const data = getDataSnapshot();
    const scale = getAxisScale(data.temperatures, data.precipitation);
    const geometry = buildAreaGeometry(
        data.temperatures,
        data.precipitation
    );
    lastAreaGeometry = geometry;

    const showTemperature = chartState.showTemperature;
    const showPrecipitation = chartState.showPrecipitation;

    const series = [];
    const colors = [];
    const strokeWidths = [];

    if (showTemperature) {
        series.push({
            name: TEMP_SERIES,
            type: "line",
            data: geometry.tempPoints,
        });
        colors.push(TEMP_COLOR);
        strokeWidths.push(3);
    }

    if (showPrecipitation) {
        series.push({
            name: PRECIP_AREA_SERIES,
            type: "line",
            data: geometry.precipPoints,
        });
        colors.push(PRECIP_REST_COLOR);
        strokeWidths.push(3);
    }

    if (series.length === 0) {
        series.push({
            name: TEMP_SERIES,
            type: "line",
            data: geometry.tempPoints,
        });
        colors.push("transparent");
        strokeWidths.push(0);
    }

    const yaxis = [];
    if (showTemperature) {
        yaxis.push(makeTemperatureYAxis(scale));
    }
    if (showPrecipitation) {
        yaxis.push(
            makePrecipitationYAxis(scale, PRECIP_AREA_SERIES)
        );
    }
    if (yaxis.length === 0) {
        yaxis.push(makeHiddenYAxis(scale));
    }

    const base = getChartOptionsBase();

    return {
        ...base,
        series,
        colors,
        chart: {
            ...base.chart,
            stacked: false,
        },
        stroke: {
            width: strokeWidths,
            curve: "straight",
            lineCap: "butt",
            lineJoin: "miter",
        },
        xaxis: {
            type: "numeric",
            min: 0,
            max: 11,
            tickAmount: 10,
            decimalsInFloat: 0,
            axisBorder: {
                show: false,
            },
            axisTicks: {
                show: false,
            },
            labels: {
                formatter: (value) => {
                    const rounded = Math.round(value);
                    return Math.abs(value - rounded) < 1e-6 &&
                        rounded >= 0 &&
                        rounded <= 11
                        ? MONTH_LABELS[rounded]
                        : "";
                },
                style: getXAxisStyle(),
            },
            tooltip: {
                enabled: false,
            },
        },
        yaxis,
    };
}

function applyChartBackground(chart) {
    const svg = chart.el.querySelector("svg.apexcharts-svg");
    if (!svg) return;

    const existingBackground = svg.querySelector(".wl-chart-background");
    if (existingBackground) {
        existingBackground.setAttribute("fill", chartState.backgroundColor);
        return;
    }

    const background = document.createElementNS(SVG_NS, "rect");
    background.setAttribute("class", "wl-chart-background");
    background.setAttribute("x", "0");
    background.setAttribute("y", "0");
    background.setAttribute(
        "width",
        chart.w.globals.svgWidth || 350
    );
    background.setAttribute(
        "height",
        chart.w.globals.svgHeight || 500
    );
    background.setAttribute("fill", chartState.backgroundColor);
    background.setAttribute("stroke", "none");

    svg.insertBefore(background, svg.firstChild);
}

function pointsToSvgPath(points, mapPoint) {
    return (
        points
            .map((point, index) => {
                const mapped = mapPoint(point);
                return (
                    (index === 0 ? "M " : "L ") +
                    mapped.x.toFixed(3) +
                    " " +
                    mapped.y.toFixed(3)
                );
            })
            .join(" ") + " Z"
    );
}

function appendFillPaths(group, runs, fillColor, mapPoint) {
    runs.forEach((points) => {
        if (points.length < 3) return;
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("class", "wl-area-fill");
        path.setAttribute("d", pointsToSvgPath(points, mapPoint));
        path.setAttribute("fill", fillColor);
        path.setAttribute("fill-opacity", "0.75");
        path.setAttribute("stroke", "none");
        group.appendChild(path);
    });
}

function injectBarTemperatureLine(chart) {
    if (!chartState.showTemperature) return;
    if (chart.el.querySelector(".wl-bar-temp-line-group")) return;

    const inner = chart.el.querySelector(".apexcharts-inner");
    if (!inner) return;

    const data = getDataSnapshot();
    const scale = getAxisScale(data.temperatures, data.precipitation);
    const gridWidth = chart.w.globals.gridWidth;
    const gridHeight = chart.w.globals.gridHeight;
    const monthSpacing = gridWidth / 11;

    // Category bar charts add padding around the month centers. Read the
    // actual grid extents so the line can be extended to both plot borders.
    let leftX = 0;
    let rightX = gridWidth;
    const gridLine = inner.querySelector(
        ".apexcharts-gridlines-horizontal line"
    );
    if (gridLine) {
        const parsedLeft = parseFloat(gridLine.getAttribute("x1"));
        const parsedRight = parseFloat(gridLine.getAttribute("x2"));
        if (Number.isFinite(parsedLeft) && Number.isFinite(parsedRight)) {
            leftX = parsedLeft;
            rightX = parsedRight;
        }
    }

    const leftMonth = leftX / monthSpacing;
    const rightMonth = 11 + (rightX - gridWidth) / monthSpacing;

    const tempValues = data.temperatures.map((value) => value * 2);
    const segments = computeSplineSegments(tempValues, 0.4);
    const points = [];

    const addPoint = (monthX, value) => {
        points.push({
            x: monthX * monthSpacing,
            y: ((scale.max - value) / (scale.max - scale.min)) * gridHeight,
        });
    };
    const clampValue = (value) =>
        Math.min(scale.max, Math.max(scale.min, value));

    const firstSegment = segments[0];
    const startSlope =
        (firstSegment.cp1.y - firstSegment.p0.y) /
        (firstSegment.cp1.x - firstSegment.p0.x);
    if (leftMonth < 0) {
        addPoint(
            leftMonth,
            clampValue(firstSegment.p0.y + startSlope * leftMonth)
        );
    }

    for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
        const segment = segments[segmentIndex];
        const firstStep = segmentIndex === 0 ? 0 : 1;
        for (
            let step = firstStep;
            step <= AREA_SAMPLES_PER_SEGMENT;
            step++
        ) {
            const t = step / AREA_SAMPLES_PER_SEGMENT;
            const point = pointOnCubicBezier(segment, t);
            addPoint(point.x, point.y);
        }
    }

    const lastSegment = segments[segments.length - 1];
    const endSlope =
        (lastSegment.p1.y - lastSegment.cp2.y) /
        (lastSegment.p1.x - lastSegment.cp2.x);
    if (rightMonth > 11) {
        addPoint(
            rightMonth,
            clampValue(
                lastSegment.p1.y + endSlope * (rightMonth - 11)
            )
        );
    }

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("class", "wl-bar-temp-line");
    path.setAttribute(
        "d",
        points
            .map(
                (point, index) =>
                    (index === 0 ? "M " : "L ") +
                    point.x.toFixed(2) +
                    " " +
                    point.y.toFixed(2)
            )
            .join(" ")
    );
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", TEMP_COLOR);
    path.setAttribute("stroke-width", "3");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");

    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("class", "wl-bar-temp-line-group");
    group.appendChild(path);

    const xAxisGroup = inner.querySelector(":scope > .apexcharts-xaxis");
    if (xAxisGroup) {
        inner.insertBefore(group, xAxisGroup);
    } else {
        inner.appendChild(group);
    }
}

function injectAreaFills(chart) {
    if (!lastAreaGeometry) return;
    if (chart.el.querySelector(".wl-area-fills")) return;

    const inner = chart.el.querySelector(".apexcharts-inner");
    if (!inner) return;

    const data = getDataSnapshot();
    const scale = getAxisScale(data.temperatures, data.precipitation);
    const gridWidth = chart.w.globals.gridWidth;
    const gridHeight = chart.w.globals.gridHeight;

    const mapPoint = (point) => ({
        x: (point.x / 11) * gridWidth,
        y: ((scale.max - point.y) / (scale.max - scale.min)) * gridHeight,
    });

    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("class", "wl-area-fills");

    if (chartState.showTemperature) {
        appendFillPaths(
            group,
            lastAreaGeometry.yellowRuns,
            "rgb(255,252,127)",
            mapPoint
        );
    }

    if (chartState.showPrecipitation) {
        appendFillPaths(
            group,
            lastAreaGeometry.blueRuns,
            "rgb(0,176,240)",
            mapPoint
        );
        appendFillPaths(
            group,
            lastAreaGeometry.darkRuns,
            "rgb(64,105,156)",
            mapPoint
        );
    }

    const seriesGroup =
        inner.querySelector(":scope > .apexcharts-line-series") ||
        inner.querySelector(".apexcharts-line-series");

    if (seriesGroup) {
        inner.insertBefore(group, seriesGroup);
    } else {
        inner.appendChild(group);
    }
}

function chartOverlaysMissing(chart) {
    if (!chart.el.querySelector(".wl-chart-background")) return true;

    if (chartMode === "area") {
        return !chart.el.querySelector(".wl-area-fills");
    }

    if (chartState.showTemperature) {
        return !chart.el.querySelector(".wl-bar-temp-line-group");
    }

    return false;
}

function applyChartOverlays(chart) {
    if (!chart || chart !== myChart) return;

    applyChartBackground(chart);

    if (chartMode === "area") {
        injectAreaFills(chart);
    } else {
        injectBarTemperatureLine(chart);
    }
}

// ApexCharts occasionally redraws its SVG after the first render. Watch the
// chart container and restore the custom background/fill/line elements if
// they were removed by such a redraw.
function attachOverlayObserver(chart) {
    if (chartObserver) {
        chartObserver.disconnect();
        chartObserver = null;
    }
    if (overlayReapplyFrame) {
        cancelAnimationFrame(overlayReapplyFrame);
        overlayReapplyFrame = null;
    }

    chartObserver = new MutationObserver(() => {
        if (chart !== myChart) return;
        if (!chartOverlaysMissing(chart)) return;
        if (overlayReapplyFrame) return;

        overlayReapplyFrame = requestAnimationFrame(() => {
            overlayReapplyFrame = null;
            if (chart === myChart) {
                applyChartOverlays(chart);
            }
        });
    });

    chartObserver.observe(chart.el, {
        childList: true,
        subtree: true,
    });
}

async function doRenderChart() {
    const container = document.getElementById(
        "precipitationAndTemperatureChart"
    );
    if (!container) return;

    if (chartObserver) {
        chartObserver.disconnect();
        chartObserver = null;
    }
    if (overlayReapplyFrame) {
        cancelAnimationFrame(overlayReapplyFrame);
        overlayReapplyFrame = null;
    }

    if (myChart) {
        try {
            myChart.destroy();
        } catch (error) {
            console.error("Fehler beim Entfernen des Diagramms:", error);
        }
        myChart = null;
    }

    container.innerHTML = "";
    updateSummary();

    const options =
        chartMode === "area" ? buildAreaOptions() : buildBarOptions();
    const chart = new ApexCharts(container, options);
    myChart = chart;

    await chart.render();

    applyChartOverlays(chart);
    attachOverlayObserver(chart);
}

function renderChart() {
    renderQueue = renderQueue
        .then(doRenderChart)
        .catch((error) => {
            console.error("Diagramm konnte nicht gezeichnet werden:", error);
        });
    return renderQueue;
}

function toggleData() {
    chartMode = chartMode === "bar" ? "area" : "bar";
    renderChart();
}

const colorPicker = document.getElementById("colorPicker");

if (colorPicker) {
    colorPicker.addEventListener("input", function () {
        chartState.backgroundColor = this.value;

        if (myChart) {
            const svg = myChart.el.querySelector("svg.apexcharts-svg");
            const background = svg
                ? svg.querySelector(".wl-chart-background")
                : null;

            if (background) {
                background.setAttribute("fill", this.value);
            }

            if (myChart.w && myChart.w.config && myChart.w.config.chart) {
                myChart.w.config.chart.background = this.value;
            }
        }
    });
}

updateSummary();
renderChart();
