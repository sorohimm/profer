package out

type ConfigEvent struct {
	TargetID string
}

type ConfigSubscription interface {
	Events() <-chan ConfigEvent
	Close()
}

type ConfigHub interface {
	Subscribe(targetID string) ConfigSubscription
	Publish(targetID string)
}
