package pprof

import (
	"fmt"
	"sort"
	"strings"
	"sync"

	"github.com/google/pprof/profile"
)

type ParserInterface interface {
	Parse(data []byte) (*EnrichedNode, error)
	Graph(data []byte, sampleType string) (*FlameGraphResult, error)
	Diff(base, target []byte, sampleType string) (*FlameGraphResult, error)
	Compare(base, target []byte, sampleType string) (*CmpResultSample, error)
}

type FlameGraphResult struct {
	Root         *EnrichedNode
	SampleTypes  []SampleTypeInfo
	SelectedType string
	SelectedUnit string
}

type SampleTypeInfo struct {
	Type  string `json:"type"`
	Unit  string `json:"unit"`
	Label string `json:"label"`
}

type DeltaType string

const (
	DeltaNew       DeltaType = "new"
	DeltaRemoved   DeltaType = "removed"
	DeltaIncreased DeltaType = "increased"
	DeltaDecreased DeltaType = "decreased"
	DeltaUnchanged DeltaType = "unchanged"
)

type Node struct {
	Delta         *int64   `json:"delta,omitempty"`
	DeltaPercent  *float64 `json:"deltaPercent,omitempty"`
	childrenIndex map[string]*Node
	DeltaType     DeltaType `json:"deltaType,omitempty"`
	Name          string    `json:"name"`
	file          string
	Children      []*Node `json:"children,omitempty"`
	Value         int64   `json:"value"`
	line          int
}

type EnrichedNode struct {
	DeltaPercent *float64        `json:"deltaPercent,omitempty"`
	Delta        *int64          `json:"delta,omitempty"`
	Color        string          `json:"color"`
	Name         string          `json:"name"`
	FullName     string          `json:"fullName"`
	Package      string          `json:"package"`
	File         string          `json:"file,omitempty"`
	DeltaType    DeltaType       `json:"deltaType,omitempty"`
	ID           string          `json:"id"`
	Children     []*EnrichedNode `json:"children,omitempty"`
	Depth        int             `json:"depth"`
	ValuePercent float64         `json:"valuePercent"`
	SelfPercent  float64         `json:"selfPercent"`
	Self         int64           `json:"self"`
	Value        int64           `json:"value"`
	Line         int             `json:"line,omitempty"`
}

type Stats struct {
	TotalValue      int64 `json:"totalValue"`
	UniqueFunctions int   `json:"uniqueFunctions"`
	MaxDepth        int   `json:"maxDepth"`
	SamplesCount    int64 `json:"samplesCount"`
}

type TopFunctionEntry struct {
	Name         string  `json:"name"`
	Package      string  `json:"package"`
	Self         int64   `json:"self"`
	SelfPercent  float64 `json:"selfPercent"`
	Total        int64   `json:"total"`
	TotalPercent float64 `json:"totalPercent"`
}

type CmpResult struct {
	NewFunctions     []DiffHotspot
	RemovedFunctions []DiffHotspot
	TopGrowers       []DiffHotspot
	TopShrinkers     []DiffHotspot
	TotalBase        int64
	TotalTarget      int64
	TotalDelta       int64
	DeltaPercent     float64
}

type DiffHotspot struct {
	SelfDeltaPercent *float64
	CumDeltaPercent  *float64
	FunctionName     string
	File             string
	Package          string
	DeltaType        DeltaType
	Line             int
	BaseSelf         int64
	TargetSelf       int64
	SelfDelta        int64
	BaseCum          int64
	TargetCum        int64
	CumDelta         int64
}

type stackEntry struct {
	name string
	file string
	line int
}

type Parser struct {
	seenInSample map[string]bool
}

func NewParser() *Parser {
	return &Parser{
		seenInSample: make(map[string]bool, 64),
	}
}

var _ ParserInterface = (*Parser)(nil)

type CmpResultSample struct {
	*CmpResult
	SelectedType         string
	SelectedUnit         string
	AvailableSampleTypes []SampleTypeInfo
}

func (p *Parser) Compare(baseData, targetData []byte, sampleType string) (*CmpResultSample, error) {
	baseProf, err := p.parseProfile(baseData)
	if err != nil {
		return nil, fmt.Errorf("failed to parse base profile: %w", err)
	}

	targetProf, err := p.parseProfile(targetData)
	if err != nil {
		return nil, fmt.Errorf("failed to parse target profile: %w", err)
	}

	availableTypes := p.getSampleTypes(baseProf)
	sampleIdx := p.findSampleIndex(baseProf, sampleType)
	selectedType := baseProf.SampleType[sampleIdx].Type
	selectedUnit := baseProf.SampleType[sampleIdx].Unit

	comparison := p.computeComparisonWithIndex(baseProf, targetProf, sampleIdx)

	return &CmpResultSample{
		CmpResult:            comparison,
		AvailableSampleTypes: availableTypes,
		SelectedType:         selectedType,
		SelectedUnit:         selectedUnit,
	}, nil
}

func (*Parser) parseProfile(data []byte) (*profile.Profile, error) {
	if len(data) == 0 {
		return nil, fmt.Errorf("empty profile data")
	}

	prof, err := profile.ParseData(data)
	if err != nil {
		preview := data
		if len(preview) > 100 {
			preview = preview[:100]
		}
		return nil, fmt.Errorf("%w (data length: %d, preview: %q)", err, len(data), preview)
	}
	return prof, nil
}

func (p *Parser) buildFlameGraph(prof *profile.Profile) *Node {
	valueIdx := p.selectBestValueIndex(prof)
	return p.buildFlameGraphWithIndex(prof, valueIdx)
}

func (p *Parser) buildFlameGraphWithIndex(prof *profile.Profile, valueIdx int) *Node {
	root := &Node{
		Name:  "root",
		Value: 0,
	}

	stackBuf := make([]stackEntry, 0, 64)

	for _, sample := range prof.Sample {
		value := sample.Value[valueIdx]
		if value == 0 {
			continue
		}

		stack := stackBuf[:0]

		for i := len(sample.Location) - 1; i >= 0; i-- {
			loc := sample.Location[i]
			for j := len(loc.Line) - 1; j >= 0; j-- {
				line := loc.Line[j]
				if line.Function != nil {
					name := line.Function.Name
					if name == "" {
						name = fmt.Sprintf("0x%x", loc.Address)
					}
					file := ""
					if line.Function.Filename != "" {
						file = shortFilename(line.Function.Filename)
					}
					stack = append(stack, stackEntry{
						name: name,
						file: file,
						line: int(line.Line),
					})
				}
			}
		}

		p.addStackToTree(root, stack, value)

		stackBuf = stack
	}

	p.calculateCumulativeValues(root)

	return root
}

func (*Parser) selectBestValueIndex(prof *profile.Profile) int {
	if len(prof.SampleType) == 0 {
		return 0
	}

	priorities := map[string]int{
		"inuse_space":   100,
		"alloc_space":   90,
		"space":         85,
		"inuse_objects": 50,
		"alloc_objects": 40,
		"contentions":   80,
		"delay":         75,
		"samples":       60,
		"count":         30,
	}

	bestIdx := 0
	bestPriority := -1

	for i, st := range prof.SampleType {
		typeName := st.Type
		priority, found := priorities[typeName]
		if found && priority > bestPriority {
			bestPriority = priority
			bestIdx = i
		}
	}

	return bestIdx
}

func (_ *Parser) addStackToTree(node *Node, stack []stackEntry, value int64) {
	current := node
	for i, entry := range stack {
		child := current.childrenIndex[entry.name]
		if child == nil {
			child = &Node{
				Name:  entry.name,
				Value: 0,
				file:  entry.file,
				line:  entry.line,
			}
			current.Children = append(current.Children, child)
			if current.childrenIndex == nil {
				current.childrenIndex = make(map[string]*Node, 4)
			}
			current.childrenIndex[entry.name] = child
		}

		if i == len(stack)-1 {
			child.Value += value
		}
		current = child
	}
}

func (p *Parser) calculateCumulativeValues(node *Node) int64 {
	total := node.Value
	for _, child := range node.Children {
		total += p.calculateCumulativeValues(child)
	}
	node.Value = total
	return total
}

func (p *Parser) buildDiffFlameGraphWithIndex(baseProf, targetProf *profile.Profile, valueIdx int) *Node {
	baseTree := p.buildFlameGraphWithIndex(baseProf, valueIdx)
	targetTree := p.buildFlameGraphWithIndex(targetProf, valueIdx)

	return p.mergeDiffTrees(baseTree, targetTree)
}

func (p *Parser) mergeDiffTrees(base, target *Node) *Node {
	result := &Node{
		Name:  target.Name,
		Value: target.Value,
	}

	baseValue := int64(0)
	if base != nil {
		baseValue = base.Value
	}

	delta := target.Value - baseValue
	result.Delta = &delta
	result.DeltaType, result.DeltaPercent = classifyDelta(delta, baseValue, target.Value)

	var getBaseChild func(name string) *Node
	if base != nil && base.childrenIndex != nil {
		getBaseChild = func(name string) *Node {
			return base.childrenIndex[name]
		}
	} else if base != nil {
		baseIdx := make(map[string]*Node, len(base.Children))
		for _, c := range base.Children {
			baseIdx[c.Name] = c
		}
		getBaseChild = func(name string) *Node {
			return baseIdx[name]
		}
	} else {
		getBaseChild = func(string) *Node { return nil }
	}

	processedBase := make(map[string]bool, len(target.Children))

	for _, targetChild := range target.Children {
		baseChild := getBaseChild(targetChild.Name)
		result.Children = append(result.Children, p.mergeDiffTrees(baseChild, targetChild))
		processedBase[targetChild.Name] = true
	}

	if base != nil {
		for _, baseChild := range base.Children {
			if !processedBase[baseChild.Name] {
				emptyTarget := &Node{Name: baseChild.Name, Value: 0}
				result.Children = append(result.Children, p.mergeDiffTrees(baseChild, emptyTarget))
			}
		}
	}

	return result
}

func classifyDelta(delta, baseValue, targetValue int64) (DeltaType, *float64) {
	switch {
	case baseValue == 0 && targetValue == 0:
		return DeltaUnchanged, nil
	case baseValue == 0:
		return DeltaNew, nil
	case targetValue == 0:
		dp := -100.0
		return DeltaRemoved, &dp
	case delta > 0:
		dp := float64(delta) / float64(baseValue) * 100
		return DeltaIncreased, &dp
	case delta < 0:
		dp := float64(delta) / float64(baseValue) * 100
		return DeltaDecreased, &dp
	default:
		dp := 0.0
		return DeltaUnchanged, &dp
	}
}

type funcStats struct {
	file string
	pkg  string
	self int64
	cum  int64
	line int
}

func (p *Parser) computeComparisonWithIndex(baseProf, targetProf *profile.Profile, valueIdx int) *CmpResult {
	baseFuncs := p.aggregateBySelfAndCumWithIndex(baseProf, valueIdx)
	targetFuncs := p.aggregateBySelfAndCumWithIndex(targetProf, valueIdx)

	var totalBase, totalTarget int64
	for _, v := range baseFuncs {
		totalBase += v.self
	}
	for _, v := range targetFuncs {
		totalTarget += v.self
	}

	totalDelta := totalTarget - totalBase
	deltaPercent := 0.0
	if totalBase > 0 {
		deltaPercent = float64(totalDelta) / float64(totalBase) * 100
	}

	allFuncs := make(map[string]struct{}, len(baseFuncs)+len(targetFuncs))
	for k := range baseFuncs {
		allFuncs[k] = struct{}{}
	}
	for k := range targetFuncs {
		allFuncs[k] = struct{}{}
	}

	var newFuncs, removedFuncs, growers, shrinkers []DiffHotspot

	for funcName := range allFuncs {
		baseStats := baseFuncs[funcName]
		targetStats := targetFuncs[funcName]

		var baseSelf, targetSelf, baseCum, targetCum int64
		file := ""
		line := 0
		pkg := ""

		if baseStats != nil {
			baseSelf = baseStats.self
			baseCum = baseStats.cum
			file = baseStats.file
			line = baseStats.line
			pkg = baseStats.pkg
		}
		if targetStats != nil {
			targetSelf = targetStats.self
			targetCum = targetStats.cum
			if file == "" {
				file = targetStats.file
				line = targetStats.line
				pkg = targetStats.pkg
			}
		}

		selfDelta := targetSelf - baseSelf
		cumDelta := targetCum - baseCum

		if selfDelta == 0 {
			continue
		}

		var selfDeltaPercent, cumDeltaPercent *float64
		var deltaType DeltaType

		switch {
		case baseSelf == 0 && targetSelf > 0:
			deltaType = DeltaNew
		case baseSelf > 0 && targetSelf == 0:
			v := -100.0
			selfDeltaPercent = &v
			deltaType = DeltaRemoved
		case selfDelta > 0:
			v := float64(selfDelta) / float64(baseSelf) * 100
			selfDeltaPercent = &v
			deltaType = DeltaIncreased
		case selfDelta < 0:
			v := float64(selfDelta) / float64(baseSelf) * 100
			selfDeltaPercent = &v
			deltaType = DeltaDecreased
		default:
			deltaType = DeltaUnchanged
		}

		if baseCum > 0 && cumDelta != 0 {
			v := float64(cumDelta) / float64(baseCum) * 100
			cumDeltaPercent = &v
		}

		hs := DiffHotspot{
			FunctionName:     funcName,
			File:             file,
			Line:             line,
			Package:          pkg,
			BaseSelf:         baseSelf,
			TargetSelf:       targetSelf,
			SelfDelta:        selfDelta,
			BaseCum:          baseCum,
			TargetCum:        targetCum,
			CumDelta:         cumDelta,
			SelfDeltaPercent: selfDeltaPercent,
			CumDeltaPercent:  cumDeltaPercent,
			DeltaType:        deltaType,
		}

		switch deltaType {
		case DeltaNew:
			newFuncs = append(newFuncs, hs)
		case DeltaRemoved:
			removedFuncs = append(removedFuncs, hs)
		case DeltaIncreased:
			growers = append(growers, hs)
		case DeltaDecreased:
			shrinkers = append(shrinkers, hs)
		}
	}

	sort.Slice(newFuncs, func(i, j int) bool {
		return newFuncs[i].SelfDelta > newFuncs[j].SelfDelta
	})

	sort.Slice(removedFuncs, func(i, j int) bool {
		return abs(removedFuncs[i].SelfDelta) > abs(removedFuncs[j].SelfDelta)
	})

	sort.Slice(growers, func(i, j int) bool {
		return growers[i].SelfDelta > growers[j].SelfDelta
	})

	sort.Slice(shrinkers, func(i, j int) bool {
		return shrinkers[i].SelfDelta < shrinkers[j].SelfDelta
	})

	if len(newFuncs) > 10 {
		newFuncs = newFuncs[:10]
	}
	if len(removedFuncs) > 10 {
		removedFuncs = removedFuncs[:10]
	}
	if len(growers) > 10 {
		growers = growers[:10]
	}
	if len(shrinkers) > 10 {
		shrinkers = shrinkers[:10]
	}

	return &CmpResult{
		TotalBase:        totalBase,
		TotalTarget:      totalTarget,
		TotalDelta:       totalDelta,
		DeltaPercent:     deltaPercent,
		NewFunctions:     newFuncs,
		RemovedFunctions: removedFuncs,
		TopGrowers:       growers,
		TopShrinkers:     shrinkers,
	}
}

func (p *Parser) aggregateBySelfAndCumWithIndex(prof *profile.Profile, valueIdx int) map[string]*funcStats {
	result := make(map[string]*funcStats)

	for _, sample := range prof.Sample {
		value := sample.Value[valueIdx]
		if value == 0 {
			continue
		}

		clear(p.seenInSample)

		for i, loc := range sample.Location {
			isLeaf := (i == 0)

			for _, line := range loc.Line {
				if line.Function == nil {
					continue
				}

				name := line.Function.Name
				if name == "" {
					continue
				}

				stats, exists := result[name]
				if !exists {
					file := ""
					if line.Function.Filename != "" {
						file = shortFilename(line.Function.Filename)
					}
					stats = &funcStats{
						file: file,
						line: int(line.Line),
						pkg:  extractPackageName(name),
					}
					result[name] = stats
				}

				if isLeaf {
					stats.self += value
				}

				if !p.seenInSample[name] {
					stats.cum += value
					p.seenInSample[name] = true
				}
			}
		}
	}

	return result
}

func shortFilename(filename string) string {
	slashCount := 0
	for i := len(filename) - 1; i >= 0; i-- {
		if filename[i] == '/' {
			slashCount++
			if slashCount == 3 {
				return filename[i+1:]
			}
		}
	}
	return filename
}

func abs(x int64) int64 {
	if x < 0 {
		return -x
	}
	return x
}

func (p *Parser) Parse(data []byte) (*EnrichedNode, error) {
	prof, err := p.parseProfile(data)
	if err != nil {
		return nil, fmt.Errorf("failed to parse profile: %w", err)
	}

	rawTree := p.buildFlameGraph(prof)
	return p.enrichNode(rawTree, rawTree.Value, 0, "0"), nil
}

func (p *Parser) Graph(data []byte, sampleType string) (*FlameGraphResult, error) {
	prof, err := p.parseProfile(data)
	if err != nil {
		return nil, fmt.Errorf("failed to parse profile: %w", err)
	}

	sampleIdx := p.findSampleIndex(prof, sampleType)
	rawTree := p.buildFlameGraphWithIndex(prof, sampleIdx)

	return &FlameGraphResult{
		Root:         p.enrichNode(rawTree, rawTree.Value, 0, "0"),
		SampleTypes:  p.getSampleTypes(prof),
		SelectedType: prof.SampleType[sampleIdx].Type,
		SelectedUnit: prof.SampleType[sampleIdx].Unit,
	}, nil
}

func (p *Parser) findSampleIndex(prof *profile.Profile, sampleType string) int {
	if sampleType == "" {
		return p.selectBestValueIndex(prof)
	}
	for i, st := range prof.SampleType {
		if st.Type == sampleType {
			return i
		}
	}
	return p.selectBestValueIndex(prof)
}

func (_ *Parser) getSampleTypes(prof *profile.Profile) []SampleTypeInfo {
	types := make([]SampleTypeInfo, 0, len(prof.SampleType))
	for _, st := range prof.SampleType {
		types = append(types, SampleTypeInfo{
			Type:  st.Type,
			Unit:  st.Unit,
			Label: formatSampleTypeLabel(st.Type),
		})
	}
	return types
}

func formatSampleTypeLabel(t string) string {
	labels := map[string]string{
		"inuse_space":   "In-use Space",
		"inuse_objects": "In-use Objects",
		"alloc_space":   "Allocated Space",
		"alloc_objects": "Allocated Objects",
		"cpu":           "CPU Time",
		"samples":       "Samples",
		"contentions":   "Contentions",
		"delay":         "Delay",
	}
	if label, ok := labels[t]; ok {
		return label
	}
	return t
}

func (p *Parser) Diff(base, target []byte, sampleType string) (*FlameGraphResult, error) {
	baseProf, err := p.parseProfile(base)
	if err != nil {
		return nil, fmt.Errorf("failed to parse base profile: %w", err)
	}

	targetProf, err := p.parseProfile(target)
	if err != nil {
		return nil, fmt.Errorf("failed to parse target profile: %w", err)
	}

	sampleIdx := p.findSampleIndex(baseProf, sampleType)
	diffTree := p.buildDiffFlameGraphWithIndex(baseProf, targetProf, sampleIdx)

	return &FlameGraphResult{
		Root:         p.enrichNode(diffTree, diffTree.Value, 0, "0"),
		SampleTypes:  p.getSampleTypes(baseProf),
		SelectedType: baseProf.SampleType[sampleIdx].Type,
		SelectedUnit: baseProf.SampleType[sampleIdx].Unit,
	}, nil
}

func (p *Parser) enrichNode(
	node *Node,
	rootValue int64,
	depth int,
	idPrefix string,
) *EnrichedNode {
	var childSum int64
	for _, c := range node.Children {
		childSum += c.Value
	}
	self := node.Value - childSum
	if self < 0 {
		self = 0
	}

	var selfPercent, valuePercent float64
	if rootValue > 0 {
		selfPercent = float64(self) / float64(rootValue) * 100
		valuePercent = float64(node.Value) / float64(rootValue) * 100
	}

	pkg := extractPackageName(node.Name)
	color := GetPackageColor(pkg)

	enriched := &EnrichedNode{
		ID:           idPrefix,
		Name:         node.Name,
		FullName:     node.Name,
		Package:      pkg,
		File:         node.file,
		Line:         node.line,
		Value:        node.Value,
		Self:         self,
		SelfPercent:  selfPercent,
		ValuePercent: valuePercent,
		Depth:        depth,
		Color:        color,
		Delta:        node.Delta,
		DeltaPercent: node.DeltaPercent,
		DeltaType:    node.DeltaType,
	}

	if len(node.Children) > 0 {
		sort.Slice(node.Children, func(i, j int) bool {
			return node.Children[i].Value > node.Children[j].Value
		})

		enriched.Children = make([]*EnrichedNode, 0, len(node.Children))
		for idx, child := range node.Children {
			childID := fmt.Sprintf("%s-%d", idPrefix, idx)
			enriched.Children = append(
				enriched.Children,
				p.enrichNode(child, rootValue, depth+1, childID),
			)
		}
	}

	return enriched
}

var packageNameCache sync.Map

func extractPackageName(funcName string) string {
	if funcName == "" || funcName == "root" {
		return ""
	}

	if cached, ok := packageNameCache.Load(funcName); ok {
		return cached.(string)
	}

	lastDot := strings.LastIndex(funcName, ".")
	if lastDot == -1 {
		packageNameCache.Store(funcName, funcName)
		return funcName
	}

	pkg := funcName[:lastDot]

	parenIdx := strings.Index(pkg, ".(")
	if parenIdx != -1 {
		pkg = pkg[:parenIdx]
	}

	packageNameCache.Store(funcName, pkg)
	return pkg
}

var goPackageColors = map[string]string{
	"runtime":                "#6b7280",
	"runtime/":               "#6b7280",
	"sync":                   "#6b7280",
	"syscall":                "#6b7280",
	"internal/":              "#6b7280",
	"net/http":               "#3b82f6",
	"net/":                   "#60a5fa",
	"crypto/":                "#8b5cf6",
	"google.golang.org/grpc": "#a78bfa",
	"google.golang.org/":     "#8b5cf6",
	"github.com/":            "#10b981",
	"encoding/json":          "#f59e0b",
	"encoding/":              "#fbbf24",
	"database/sql":           "#ec4899",
	"io":                     "#06b6d4",
	"os":                     "#14b8a6",
	"fmt":                    "#a3a3a3",
	"reflect":                "#f472b6",
	"testing":                "#a3e635",
}

var sortedPrefixes []string

func init() {
	sortedPrefixes = make([]string, 0, len(goPackageColors))
	for prefix := range goPackageColors {
		sortedPrefixes = append(sortedPrefixes, prefix)
	}
	sort.Slice(sortedPrefixes, func(i, j int) bool {
		return len(sortedPrefixes[i]) > len(sortedPrefixes[j])
	})
}

var packageColorCache sync.Map

func GetPackageColor(pkg string) string {
	if cached, ok := packageColorCache.Load(pkg); ok {
		return cached.(string)
	}

	for _, prefix := range sortedPrefixes {
		if strings.HasPrefix(pkg, prefix) {
			color := goPackageColors[prefix]
			packageColorCache.Store(pkg, color)
			return color
		}
	}

	h := uint32(0)
	for i := 0; i < len(pkg); i++ {
		h = (h << 5) - h + uint32(pkg[i])
	}
	hue := int(h % 360)
	color := hslToHex(hue, 55, 45)
	packageColorCache.Store(pkg, color)
	return color
}

func hslToHex(h, s, l int) string {
	sf := float64(s) / 100
	lf := float64(l) / 100
	a := sf * min(lf, 1-lf)

	f := func(n int) int {
		k := (n + h/30) % 12
		v := lf - a*max(min(min(float64(k)-3, float64(9-k)), 1), -1)
		return int(v * 255)
	}

	r, g, b := f(0), f(8), f(4)
	return fmt.Sprintf("#%02x%02x%02x", clamp(r), clamp(g), clamp(b))
}

func clamp(v int) int {
	if v < 0 {
		return 0
	}
	if v > 255 {
		return 255
	}
	return v
}

func ComputeStats(root *EnrichedNode) *Stats {
	uniqueNames := make(map[string]struct{})
	maxDepth := 0

	var traverse func(n *EnrichedNode)
	traverse = func(n *EnrichedNode) {
		if n.Name != "root" && n.Name != "" {
			uniqueNames[n.Name] = struct{}{}
		}
		if n.Depth > maxDepth {
			maxDepth = n.Depth
		}
		for _, c := range n.Children {
			traverse(c)
		}
	}
	traverse(root)

	return &Stats{
		TotalValue:      root.Value,
		UniqueFunctions: len(uniqueNames),
		MaxDepth:        maxDepth + 1,
		SamplesCount:    root.Value,
	}
}

func ComputeTopFunctions(
	root *EnrichedNode,
	rootValue int64,
	limit int,
) []TopFunctionEntry {
	type funcData struct {
		self  int64
		total int64
	}
	funcs := make(map[string]*funcData)

	var traverse func(n *EnrichedNode)
	traverse = func(n *EnrichedNode) {
		if n.Name != "root" && n.Name != "" {
			if existing, ok := funcs[n.Name]; ok {
				existing.self += n.Self
				existing.total += n.Value
			} else {
				funcs[n.Name] = &funcData{self: n.Self, total: n.Value}
			}
		}
		for _, c := range n.Children {
			traverse(c)
		}
	}
	traverse(root)

	entries := make([]TopFunctionEntry, 0, len(funcs))
	for name, data := range funcs {
		if data.self <= 0 {
			continue
		}
		var selfPercent, totalPercent float64
		if rootValue > 0 {
			selfPercent = float64(data.self) / float64(rootValue) * 100
			totalPercent = float64(data.total) / float64(rootValue) * 100
		}
		entries = append(entries, TopFunctionEntry{
			Name:         name,
			Package:      extractPackageName(name),
			Self:         data.self,
			SelfPercent:  selfPercent,
			Total:        data.total,
			TotalPercent: totalPercent,
		})
	}

	sort.Slice(entries, func(i, j int) bool {
		return entries[i].Self > entries[j].Self
	})

	if len(entries) > limit {
		entries = entries[:limit]
	}

	return entries
}
